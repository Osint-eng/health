import { Router, type Request, type Response } from 'express';
import { findDocumentOrEmergencySource, listIndexedDocuments } from '../services/knowledge.ts';

export const libraryRouter = Router();

// GET /api/library (Health Library Articles)
libraryRouter.get('/library', (req: Request, res: Response) => {
  const { topic, search } = req.query;
  res.json(listIndexedDocuments(topic, search));
});

// GET /api/library/:id (Article Details with Chunks)
libraryRouter.get('/library/:id', (req: Request, res: Response) => {
  const doc = findDocumentOrEmergencySource(req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Article not found' });
    return;
  }
  res.json(doc);
});

// GET /api/sources/:id (Source Provenance & Excerpts)
libraryRouter.get('/sources/:id', (req: Request, res: Response) => {
  const doc = findDocumentOrEmergencySource(req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Source document not found' });
    return;
  }
  res.json(doc);
});
