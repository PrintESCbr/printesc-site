// Recebe o formulário de demonstração e envia as respostas por e-mail (Gmail do Google Workspace).
// Variáveis na Vercel: GMAIL_USER (conta que envia), GMAIL_APP_PASSWORD (senha de app), LEAD_TO (quem recebe).
const nodemailer = require('nodemailer');

const ORIGENS = [/^https:\/\/(www\.)?printesc\.com$/, /^https:\/\/printesc-site[a-z0-9-]*\.vercel\.app$/];
const limite = new Map(); // limite simples por endereço de rede, por instância

function txt(v, max) {
  return typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '';
}
function esc(s) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function digitos(s) { return s.replace(/\D/g, ''); }
function cnpjValido(c) {
  c = digitos(c);
  if (!c) return true;
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === +c[12] && dv(13) === +c[13];
}

const CARGOS = ['Sócio ou diretor', 'Gerente comercial', 'Gerente de operações ou técnico', 'Técnico', 'Financeiro ou administrativo', 'Outro'];
const FAIXAS = ['Até 300', '301 a 1.285', '1.286 a 3.333', '3.334 ou mais'];
const SISTEMAS = ['', 'Nada ou planilha', 'Outro sistema'];
const HORARIOS = ['', 'Manhã', 'Tarde'];
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false }); }

  const origem = req.headers.origin || '';
  if (origem && !ORIGENS.some(r => r.test(origem))) return res.status(403).json({ ok: false });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconhecido';
  const agora = Date.now();
  const hist = (limite.get(ip) || []).filter(t => agora - t < 60 * 60 * 1000);
  if (hist.length >= 5) return res.status(429).json({ ok: false, erro: 'Muitos envios seguidos.' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ ok: false });

  // Robôs: campo-isca preenchido ou envio rápido demais. Responde "ok" sem enviar nada.
  if (txt(b.site, 200) || Number(b.tempo) < 4) return res.status(200).json({ ok: true });

  const d = {
    nome: txt(b.nome, 120), email: txt(b.email, 160), whatsapp: txt(b.whatsapp, 20),
    cargo: txt(b.cargo, 60), cargo_outro: txt(b.cargo_outro, 80),
    empresa: txt(b.empresa, 140), cnpj: txt(b.cnpj, 18), cidade: txt(b.cidade, 80), uf: txt(b.uf, 2),
    equipamentos: txt(b.equipamentos, 30), sistema: txt(b.sistema, 30), sistema_outro: txt(b.sistema_outro, 80),
    horario: txt(b.horario, 10), mensagem: txt(b.mensagem, 2000),
    texto_consentimento: txt(b.texto_consentimento, 500), pagina: txt(b.pagina, 300),
  };
  const zap = digitos(d.whatsapp);
  const invalido =
    d.nome.length < 3 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email) || !(zap.length === 10 || zap.length === 11) ||
    !CARGOS.includes(d.cargo) || d.empresa.length < 2 || !cnpjValido(d.cnpj) || d.cidade.length < 2 || !UFS.includes(d.uf) ||
    !FAIXAS.includes(d.equipamentos) || !SISTEMAS.includes(d.sistema) || !HORARIOS.includes(d.horario) || b.consentimento !== true;
  if (invalido) return res.status(400).json({ ok: false, erro: 'Confira os campos do formulário.' });

  const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
  const para = process.env.LEAD_TO || GMAIL_USER;
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) { console.error('Faltam GMAIL_USER/GMAIL_APP_PASSWORD'); return res.status(500).json({ ok: false }); }

  const quando = new Date(agora).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium' });
  const cargo = d.cargo === 'Outro' && d.cargo_outro ? `Outro: ${d.cargo_outro}` : d.cargo;
  const sistema = d.sistema === 'Outro sistema' && d.sistema_outro ? `Outro sistema: ${d.sistema_outro}` : (d.sistema || '—');
  const linkZap = `https://wa.me/55${zap}`;

  const linhas = [
    ['Seus dados', null],
    ['Nome', d.nome], ['E-mail', d.email], ['WhatsApp', d.whatsapp], ['Cargo', cargo],
    ['Empresa', null],
    ['Empresa', d.empresa], ['CNPJ', d.cnpj || '—'], ['Cidade', `${d.cidade} / ${d.uf}`],
    ['Equipamentos gerenciados', d.equipamentos], ['O que usam hoje', sistema], ['Melhor horário', d.horario || '—'],
    ['Mensagem', d.mensagem || '—'],
    ['Autorização de contato (registro)', null],
    ['Autorizou', 'Sim, marcou a caixa (desmarcada por padrão)'], ['Data e hora', `${quando} (horário de Brasília)`],
    ['Endereço de rede', ip], ['Navegador', txt(String(req.headers['user-agent'] || ''), 300) || '—'],
    ['Página', d.pagina || '—'], ['Texto autorizado', d.texto_consentimento || '—'],
  ];

  const texto = linhas.map(([k, v]) => (v === null ? `\n== ${k} ==` : `${k}: ${v}`)).join('\n').trim();
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#0A1F44;max-width:640px">
<h2 style="margin:0 0 4px">Novo pedido de demonstração</h2>
<p style="margin:0 0 16px;color:#5A6E8A">${esc(d.empresa)} · ${esc(d.equipamentos)} equipamentos</p>
<p style="margin:0 0 20px"><a href="${linkZap}" style="background:#0A1F44;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">Chamar no WhatsApp</a>
&nbsp; <a href="mailto:${esc(d.email)}" style="color:#2563EB">Responder por e-mail</a></p>
<table style="border-collapse:collapse;width:100%">${linhas.map(([k, v]) => v === null
    ? `<tr><td colspan="2" style="padding:18px 0 6px;font-weight:bold;font-size:16px;border-bottom:2px solid #0A1F44">${esc(k)}</td></tr>`
    : `<tr><td style="padding:8px 12px 8px 0;color:#5A6E8A;vertical-align:top;white-space:nowrap;border-bottom:1px solid #E6EBF2">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #E6EBF2;white-space:pre-wrap">${esc(String(v))}</td></tr>`).join('')}</table>
</div>`;

  try {
    const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });
    await t.sendMail({
      from: `"Site PrintESC" <${GMAIL_USER}>`,
      to: para,
      replyTo: `"${d.nome.replace(/"/g, '')}" <${d.email}>`,
      subject: `Demonstração: ${d.empresa} (${d.nome})`,
      text: texto,
      html,
    });
  } catch (e) {
    console.error('Falha ao enviar e-mail:', e && e.message);
    return res.status(502).json({ ok: false });
  }
  hist.push(agora); limite.set(ip, hist);
  return res.status(200).json({ ok: true });
};
