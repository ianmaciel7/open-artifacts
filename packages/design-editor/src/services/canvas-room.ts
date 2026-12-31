import { toast } from '@openhandoff/ui';
import type { Canvas } from '@openhandoff/design-core';
import { roomRefusal, type Adding } from '../lib/canvas-room.ts';
import { announce } from './announce.ts';

export function canAddNotes(canvas: Canvas, count: number, action: Adding = 'add'): boolean {
  const title = roomRefusal(canvas, count, action);
  if (!title) return true;
  toast.add({ title });
  announce(title);
  return false;
}
