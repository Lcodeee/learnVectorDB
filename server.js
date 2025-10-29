const express = require('express');
const { GoogleGenAI } = require('@google/genai');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const pdf = require('pdf-parse');

const app = express();
const port = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const upload = multer({ storage: multer.memoryStorage() });

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'vectordb',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
});

async function getEmbedding(text) {
  // this is NOT CORRECT WAY TO USE THE API
  // const model = ai.getGenerativeModel({ model: 'text-embedding-004' });
  // const result = await model.embedContent(text);
  // return result.embedding.values;

  const result = await ai.models.embedContent({
    model: 'text-embedding-004',
    contents: text
  });
  return result.embeddings[0].values;
}

app.post('/api/save-text', async (req, res) => {
  try {
    const { text } = req.body;
    const embedding = await getEmbedding(text);

    const query = 'INSERT INTO documents (content, embedding) VALUES ($1, $2) RETURNING id';
    const result = await pool.query(query, [text, JSON.stringify(embedding)]);

    res.json({ success: true, id: result.rows[0].id });
  } catch (error) {
    console.error('Error saving text:', error);
    res.status(500).json({ error: 'Failed to save text' });
  }
});

app.post('/api/save-pdf', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file uploaded' });
    }

    const pdfData = await pdf(req.file.buffer);
    const text = pdfData.text;
    
    const embedding = await getEmbedding(text);
    const query = 'INSERT INTO documents (content, embedding) VALUES ($1, $2) RETURNING id';
    const result = await pool.query(query, [text, JSON.stringify(embedding)]);

    res.json({ success: true, id: result.rows[0].id, extractedText: text.substring(0, 200) + '...' });
  } catch (error) {
    console.error('Error saving PDF:', error);
    res.status(500).json({ error: 'Failed to save PDF' });
  }
});

app.post('/api/search', async (req, res) => {
  try {
    const { question } = req.body;
    const questionEmbedding = await getEmbedding(question);

    const query = `
      SELECT content, embedding <-> $1::vector as distance 
      FROM documents 
      ORDER BY embedding <-> $1::vector 
      LIMIT 3
    `;

    const result = await pool.query(query, [JSON.stringify(questionEmbedding)]);
    const relevantDocs = result.rows.map(row => row.content);
    const prompt = `Based on the following documents, answer the question: "${question}"\n\nDocuments:\n${relevantDocs.join('\n\n')}`;

    // GoogleGenAI.models.generateContent
    const aiResponse = await ai.models.generateContent({
      model: 'gemini-2.0-flash-exp',
      contents: prompt
    });

    console.log("aiResponse.candidates[0].content ========", aiResponse.candidates[0].content);

    const answer = aiResponse.candidates[0].content.parts[0].text;

    res.json({ answer, sources: relevantDocs });
  } catch (error) {
    console.error('Error searching:', error);
    res.status(500).json({ error: 'Failed to search' });
  }
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});