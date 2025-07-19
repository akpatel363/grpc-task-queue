import { z } from 'zod';

export const createJobSchema = z.object({
  duration: z.number().int().min(1).max(60000).optional().default(5000),
  priority: z.number().int().min(1).max(10).optional().default(1),
  name: z.string().optional().default('default-job'),
});

export type CreateJobInput = z.infer<typeof createJobSchema>;
