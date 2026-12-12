// Runs the Postman API collection with Newman against a fresh test server.
// Usage: npm run test:api
const { spawn } = require('child_process');
const path = require('path');
const newman = require('newman');

const PORT = process.env.API_TEST_PORT || '3100';
const baseUrl = `http://localhost:${PORT}`;
const root = path.join(__dirname, '..');

const server = spawn(process.execPath, [path.join(__dirname, 'test-server.js')], {
  env: { ...process.env, PORT, DB_PATH: path.join(root, 'data', 'api-test.db') },
  stdio: ['ignore', 'inherit', 'ignore'], // server-side error logs are expected during negative tests
});

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const res = await fetch(baseUrl + '/');
      if (res.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Test server did not start on ' + baseUrl);
}

waitForServer()
  .then(() => {
    newman.run(
      {
        collection: require(path.join(root, 'tests', 'api', 'sushi-api.postman_collection.json')),
        envVar: [{ key: 'baseUrl', value: baseUrl }],
        reporters: ['cli', 'junit'],
        reporter: { junit: { export: path.join(root, 'test-results', 'api-junit.xml') } },
      },
      (err, summary) => {
        server.kill();
        if (err) {
          console.error(err);
          process.exit(1);
        }
        process.exit(summary.run.failures.length > 0 ? 1 : 0);
      }
    );
  })
  .catch((err) => {
    console.error(err.message);
    server.kill();
    process.exit(1);
  });
