// A demonstração tem uma base de dados própria e só aceita ligações neste computador.
process.env.RESERVASTUDY_DB = 'data/demonstracao.sqlite';
process.env.NODE_ENV = 'development';
delete process.env.PUBLIC_ORIGIN;
const { randomBytes, randomUUID, scryptSync } = require('node:crypto');
const { execFile } = require('node:child_process');
const db = require('./store');
const server = require('./app');
const email = 'admin@reservastudy.test';
const password = randomBytes(12).toString('base64url');
const salt = randomBytes(16).toString('hex');
const hash = scryptSync(password,salt,64).toString('hex');
db.exec('BEGIN IMMEDIATE');
try {
  db.prepare("INSERT INTO users VALUES(?,?,?,?,?,'admin') ON CONFLICT(email) DO UPDATE SET salt=excluded.salt,hash=excluded.hash WHERE users.role='admin'")
    .run(randomUUID(),email,'Administração',salt,hash);
  db.prepare('DELETE FROM sessions WHERE userId=(SELECT id FROM users WHERE email=?)').run(email);
  db.exec('COMMIT');
} catch (error) { db.exec('ROLLBACK'); throw error; }
server.listen(0,'127.0.0.1',() => {
  const url='http://127.0.0.1:'+server.address().port;
  console.log('\nReservaStudy | Demonstração local\n\nSite:',url,'\n\nAdministrador:',email,'\nPalavra-passe desta apresentação:',password);
  console.log('\nPara mostrar o perfil de estudante, usa Criar conta de estudante no site.\nMantém esta janela aberta durante a apresentação.');
  if (process.platform==='win32') execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],error=>{
    if (error) console.log('Abre o endereço acima no teu navegador.');
  });
});
