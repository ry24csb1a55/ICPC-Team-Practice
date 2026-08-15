const { executeCode } = require('../services/executionService');

const runCode = async (req, res) => {
  try {
    const { language, code, stdin } = req.body;
    if (!['cpp', 'java', 'python'].includes(language)) {
      return res.status(400).json({ message: 'Invalid language specified' });
    }
    if (!code) {
      return res.status(400).json({ message: 'Code is required' });
    }

    const result = await executeCode({ language, code, stdin, timeout: 5000 });
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  runCode
};
