const db = require('./store');
const email = (process.argv[2] || '').trim().toLowerCase();
const id = process.argv[3];
const user = db.prepare('SELECT id,name,email FROM users WHERE email=?').get(email);
if (!user) {
  console.error('Cria primeiro a conta no site. Depois usa: npm run admin -- email');
  process.exitCode = 1;
} else if (id !== user.id) {
  console.log('Confirma que esta é a tua conta e compara o código apresentado no site.');
  console.log(user.name, user.email, user.id);
  console.log('Para atribuir o perfil, executa: npm run admin --', user.email, user.id);
} else {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare("UPDATE users SET role='admin' WHERE id=?").run(id);
    db.prepare('DELETE FROM sessions WHERE userId=?').run(id);
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  console.log('Perfil de administrador atribuído. Volta a entrar no site.');
}
