// Starts the app on a fresh, throwaway database so automated tests never
// touch the development data in data/sushi.db.
const fs = require('fs');
const path = require('path');

const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'test.db');
process.env.DB_PATH = dbPath;
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
fs.rmSync(dbPath, { force: true });

const app = require('../server');

const port = Number(process.env.PORT || 3100);
app.listen(port, () => {
  console.log(`Test server running at http://localhost:${port} (database: ${dbPath})`);
});
