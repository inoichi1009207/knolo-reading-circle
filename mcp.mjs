import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';

export async function withServer(executable, config, options, use) {
  const child = spawn(process.execPath, [executable, '--config', config], {
    ...options, stdio: ['pipe', 'pipe', 'inherit'], timeout: 30000
  });
  const exit = once(child, 'exit');
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  const send = message => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  async function request(method, params) {
    send({ method, params, id: ++id });
    for (;;) {
      const { value, done } = await lines.next();
      if (done) throw Error('MCP closed before replying to ' + method);
      const response = JSON.parse(value);
      if (response.id === undefined) continue;
      assert.equal(response.id, id);
      if (response.error) throw Error(response.error.message);
      return response.result;
    }
  }
  try {
    const hello = await request('initialize', {
      protocolVersion: '2025-06-18', capabilities: {},
      clientInfo: { name: 'reading-circle', version: '1' }
    });
    assert.equal(hello.serverInfo.version, '0.2.4');
    send({ method: 'notifications/initialized' });
    return await use(async (name, args) => {
      const result = await request('tools/call', { name, arguments: args });
      if (result.isError) throw Error(result.content[0].text);
      return result.structuredContent;
    });
  } finally {
    child.stdin.end();
    const [status] = await exit;
    assert.equal(status, 0, 'MCP server failed');
  }
}
