# Vector Database System

A complete system for storing text as vectors in PostgreSQL and querying them using Gemini AI.

## Setup

1. Install Docker and Docker Compose
2. Run the system:
   ```bash
   docker-compose up --build
   ```
3. Open http://localhost:3000 in your browser

## Features

- Save text documents as vectors in PostgreSQL
- Search and get AI-powered answers based on stored documents
- Simple web interface for interaction

## API Endpoints

- `POST /api/save-text` - Save text to vector database
- `POST /api/search` - Search and get AI-generated answers