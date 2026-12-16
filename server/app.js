const http = require('node:http');
const { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const db = require('./store');
const { validateBooking } = require('../src/booking-domain');
const { version } = require('../package.json');
const assets = new Map([
  ['/', ['index.html','text/html']], ['/index.html',['index.html','text/html']],
  ...['app','admin-domain','booking-domain'].map(n => ['/src/'+n+'.js',['src/'+n+'.js','text/javascript']]),
  ['/src/styles.css',['src/styles.css','text/css']]
]);
const rooms = ['lounge','atelier','norte','jardim'].map(id => ({ id }));
const attempts = new Map();
const now = () => Math.floor(Date.now()/1000);
const digest = value => createHash('sha256').update(value).digest('hex');
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const errors = {'room-conflict':'Esta sala já está ocupada nesse horário.','invalid-date':'Data inválida.','past-date':'Escolhe hoje ou uma data futura.','invalid-room':'Sala inválida.','invalid-time':'Verifica o intervalo horário.','outside-hours':'As salas funcionam entre as 08:00 e as 21:00.','invalid-name':'Nome inválido.'};
function limit(ip) {
  let slot = attempts.get(ip);
  if (!slot || slot.until <= now()) {
    for (const [key,v] of attempts) if (v.until <= now()) attempts.delete(key);
    slot = {count:0,until:now()+600}; attempts.set(ip,slot);
  }
  if (++slot.count > 30) fail(429,'Demasiadas tentativas. Tenta novamente mais tarde.');
}
function cookie(token, age) {
  return 'rs_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+
    (process.env.NODE_ENV === 'production' ? '; Secure' : '');
}
async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') fail(415,'É necessário enviar JSON.');
  let size=0; const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>8192) fail(413,'Pedido demasiado longo.');
    chunks.push(chunk);
  }
  try {
    const data=JSON.parse(Buffer.concat(chunks).toString());
    if (!data || typeof data!=='object' || Array.isArray(data)) throw new Error();
    return data;
  } catch { fail(400,'Pedido inválido.'); }
}
function booking(user, action, id, fields) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const old = id && db.prepare('SELECT * FROM bookings WHERE id=?').get(id);
    if (id && (!old || (user.role!=='admin' && old.owner!==user.id))) fail(404,'Reserva não encontrada.');
    if (id && action!=='cancel' && user.role!=='admin') fail(403,'Apenas para administração.');
    if (action==='delete') db.prepare('DELETE FROM bookings WHERE id=?').run(id);
    else if (action==='cancel') db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(id);
    else {
      const row = action==='restore' ? {...old, status:'booked'} : {
        id:id || randomUUID(), owner:old?.owner || user.id,
        name:old ? fields.name : user.name, roomId:fields.roomId, date:fields.date,
        start:fields.start, end:fields.end, status:old?.status || 'booked'
      };
      if (action==='restore' && old.status!=='cancelled') fail(409,'Esta reserva já está ativa.');
      if (![row.name,row.roomId,row.date,row.start,row.end].every(v=>typeof v==='string')) fail(400,'Preenche os dados da reserva.');
      const others = db.prepare("SELECT start,end,status,roomId,date FROM bookings WHERE roomId=? AND date=? AND status='booked' AND id<>?").all(row.roomId,row.date,row.id);
      const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Lisbon'});
      const check=validateBooking(row,row.status==='cancelled'?[]:others,rooms,today);
      if (!check.valid) fail(check.errors.includes('room-conflict')?409:400,errors[check.errors[0]]);
      db.prepare('INSERT INTO bookings VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,roomId=excluded.roomId,date=excluded.date,start=excluded.start,end=excluded.end,status=excluded.status')
        .run(row.id,row.owner,check.name,row.roomId,row.date,row.start,row.end,row.status);
    }
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
async function handle(req,res) {
  const path = req.url.split('?')[0];
  const send = (status,data) => { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data)); };
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if (req.method==='GET' && assets.has(path)) {
    const [file,type]=assets.get(path);
    const bytes=await readFile(resolve(__dirname,'..',file));
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});return res.end(bytes);
  }
  if (!path.startsWith('/api/')) fail(404,'Página não encontrada.');
  // Verificação de saúde usada pelo pipeline: confirma a versão publicada e o acesso à base de dados.
  if (req.method==='GET' && path==='/api/health') {
    db.prepare('SELECT 1').get();
    return send(200,{estado:'ok',versao:version,commit:process.env.APP_COMMIT || 'local',baseDados:'ok'});
  }
  if (req.method!=='GET' && req.headers.origin) {
    const origin=process.env.PUBLIC_ORIGIN || 'http://'+req.headers.host;
    if (req.headers.origin!==origin) fail(403,'Origem inválida.');
  }
  const token=(req.headers.cookie || '').match(/(?:^|;\s*)rs_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const user=token && db.prepare('SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.userId WHERE s.token=? AND s.expires>?').get(digest(token),now());
  if (req.method==='GET' && path==='/api/session') return send(200,{user:user || null});
  if (req.method==='POST' && ['/api/login','/api/register'].includes(path)) {
    limit(req.socket.remoteAddress);
    const data=await body(req);
    const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
    const pw=data.password;
    if (email.length>254 || !validEmail.test(email) || typeof pw!=='string' || pw.length>256) fail(400,'Verifica o email e a palavra-passe.');
    let account;
    if (path==='/api/register') {
      const name=typeof data.name==='string'?data.name.trim():'';
      if (!name || name.length>80 || pw.length<12) fail(400,'Indica o nome e uma palavra-passe de pelo menos 12 caracteres.');
      const salt=randomBytes(16).toString('hex');
      const hash=await derive(pw,salt,64);
      const id=randomUUID();
      const saved=db.prepare('INSERT INTO users(id,email,name,salt,hash) VALUES(?,?,?,?,?) ON CONFLICT(email) DO NOTHING').run(id,email,name,salt,hash.toString('hex'));
      if (!saved.changes) fail(409,'Já existe uma conta com este email.');
      account={id};
    } else {
      account=db.prepare('SELECT id,salt,hash FROM users WHERE email=?').get(email);
      const hash=await derive(pw,account?.salt || 'unknown-account',64);
      if (!account || !timingSafeEqual(hash,Buffer.from(account.hash,'hex'))) fail(401,'Email ou palavra-passe incorretos.');
    }
    const session=randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(now(),digest(token || ''));
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(session),account.id,now()+28800);
    res.setHeader('Set-Cookie',cookie(session,28800));return send(200,{ok:true});
  }
  if (!user) fail(401,'Inicia sessão para continuar.');
  if (req.method==='GET' && path==='/api/bookings') {
    const rows=db.prepare('SELECT * FROM bookings').all().flatMap(b=>{
      if (user.role==='admin' || b.owner===user.id) {
        const {owner,...row}=b;return [{...row,mine:owner===user.id}];
      }
      return b.status==='booked'?[{roomId:b.roomId,date:b.date,start:b.start,end:b.end,status:b.status}]:[];
    });return send(200,rows);
  }
  if (req.method!=='POST') fail(404,'Operação desconhecida.');
  const fields=await body(req);
  if (path==='/api/logout') {
    db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
    res.setHeader('Set-Cookie',cookie('',0));return send(200,{ok:true});
  }
  if (path==='/api/bookings') booking(user,'create',null,fields);
  else {
    const match=path.match(/^\/api\/bookings\/([\w-]+)\/(edit|cancel|restore|delete)$/);
    if (!match) fail(404,'Operação desconhecida.');
    booking(user,match[2],match[1],fields);
  }
  send(200,{ok:true});
}
const server = http.createServer((req,res)=>handle(req,res).catch(error=>{
  if (!error.status) console.error(error);
  if (!res.headersSent) res.writeHead(error.status || 500,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify({error:error.status?error.message:'Erro interno.'}));
 }));
module.exports = server;
if (require.main === module) {
  const host = process.env.HOST || '127.0.0.1';
  server.listen(Number(process.env.PORT || 3000), host, () => {
    console.log('ReservaStudy em http://'+host+':'+server.address().port);
  });
}
