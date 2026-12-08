import { z } from 'zod';
export const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),

  phone: z.string().trim().min(7).max(40).optional(),
  occupation:z.string().trim().max(120).optional(),
  region:z.string().trim().max(80).optional(),
  commune:z.string().trim().max(80).optional(),
  metadata: z.record(z.string(), z.unknown()).optional()
}).strict();
export const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(40).optional(),
  message: z.string().trim().min(10).max(5000)
});
export const checkoutSchema = z.object({courseId:z.string().uuid(), userId:z.string().optional()});


