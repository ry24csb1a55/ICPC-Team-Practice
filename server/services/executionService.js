const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const execAsync = promisify(exec);
const os = require('os');
const { v4: uuidv4 } = require('uuid');

async function executeCode({ language, code, stdin, timeout = 5000 }) {
  const tmpDir = path.join(os.tmpdir(), `exec_${uuidv4()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  
  const startTime = Date.now();
  let result = { stdout: '', stderr: '', exitCode: 0, executionTime: 0, error: null };

  const stdinFile = path.join(tmpDir, 'stdin.txt');
  fs.writeFileSync(stdinFile, stdin || '');

  try {
    if (language === 'cpp') {
      const sourceFile = path.join(tmpDir, 'main.cpp');
      const exeFile = path.join(tmpDir, process.platform === 'win32' ? 'main.exe' : 'main');
      fs.writeFileSync(sourceFile, code);
      
      try {
        await execAsync(`g++ -o "${exeFile}" "${sourceFile}" -std=c++17`);
      } catch (compileErr) {
        return { ...result, stderr: compileErr.stderr || compileErr.message, exitCode: 1, executionTime: Date.now() - startTime };
      }

      const runCmd = process.platform === 'win32' ? `"${exeFile}"` : `"${exeFile}"`;
      const { stdout, stderr } = await execAsync(`${runCmd} < "${stdinFile}"`, { timeout });
      result.stdout = stdout;
      result.stderr = stderr;
    } else if (language === 'java') {
      const sourceFile = path.join(tmpDir, 'Main.java');
      fs.writeFileSync(sourceFile, code);

      try {
        await execAsync(`javac "${sourceFile}" -d "${tmpDir}"`);
      } catch (compileErr) {
        return { ...result, stderr: compileErr.stderr || compileErr.message, exitCode: 1, executionTime: Date.now() - startTime };
      }

      const { stdout, stderr } = await execAsync(`java -cp "${tmpDir}" Main < "${stdinFile}"`, { timeout });
      result.stdout = stdout;
      result.stderr = stderr;
    } else if (language === 'python') {
      const sourceFile = path.join(tmpDir, 'main.py');
      fs.writeFileSync(sourceFile, code);
      
      const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
      const { stdout, stderr } = await execAsync(`${pyCmd} "${sourceFile}" < "${stdinFile}"`, { timeout });
      result.stdout = stdout;
      result.stderr = stderr;
    } else {
      throw new Error(`Unsupported language: ${language}`);
    }
  } catch (err) {
    result.error = err.message;
    if (err.killed) {
      result.stderr = 'Execution timed out';
      result.exitCode = 143; // Standard SIGTERM exit code or similar indicating timeout
    } else {
      result.stderr = err.stderr || err.message;
      result.exitCode = err.code || 1;
    }
  } finally {
    result.executionTime = Date.now() - startTime;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return result;
}

module.exports = {
  executeCode
};
