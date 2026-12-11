import { Router, type Request, type Response } from 'express';
import { getEmergencyContacts } from '../services/emergency.ts';

export const emergencyRouter = Router();

// GET /api/emergency/contacts
emergencyRouter.get('/emergency/contacts', (_req: Request, res: Response) => {
  res.json(getEmergencyContacts());
});
