function mensagem(nick,decisao){
  const nome=String(nick||'').replace(/[\r\n]/g,' ').slice(0,60)
  const aprovada=decisao==='approved'
  const subject=aprovada?'🌙 Uma nova estrela chegou! ✦':'🌙 Resultado do seu tryout ☾'
  const corpo=aprovada?'Você passou no tryout da Lunar Stars! ✨ Estamos muito felizes em ter você com a gente. Chama a liderança pra combinar seu primeiro treino com o time. Te esperamos na call! 🎧':'Desta vez, você não passou no tryout da Lunar Stars. Obrigada por dedicar seu tempo e jogar com a gente. Se quiser conversar sobre o resultado ou pedir um feedback, é só responder a este e-mail. Torcemos por você nas próximas partidas! ✨'
  const saudacao=nome?'Oii, '+nome+'! 💜':'Oii! 💜'
  const text=saudacao+'\n\n'+corpo+'\n\nCom carinho,\nLunar Stars ☾ ⋆｡°✩'
  const safe=saudacao.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const html=`<div lang="pt-BR" style="padding:24px;background:#190f29;color:#fff7ff;font:16px/1.65 Arial,sans-serif"><div style="max-width:500px;margin:auto;background:#302044;padding:28px;border-radius:22px;border:1px solid #76568b"><div style="letter-spacing:3px;color:#efbfdf;font-size:12px">☾ LUNAR STARS ✦</div><h2 style="color:#ffd5ee;font-size:22px">${safe}</h2><p>${corpo}</p><p style="color:#f0c6e9">Com carinho,<br><strong>Lunar Stars ☾ ⋆｡°✩</strong></p></div></div>`
  return {subject,text,html}
}
module.exports={mensagem}
