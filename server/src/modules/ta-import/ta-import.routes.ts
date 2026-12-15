import { Router } from 'express';
import multer from 'multer';
import { actorOf, type Guard } from '../../lib/http';
import { AppError, NotFoundError } from '../../lib/errors';
import { buildTemplate, parseSpreadsheet } from './ta-import.parser';
import { FileTooLargeError, MAX_FILE_BYTES } from './ta-import.types';
import type { ImportService } from './ta-import.service';

export function createImportRouter(deps: {
  importer: ImportService;
  batches: { list(): Promise<unknown[]>; findById(id: string): Promise<unknown> };
  guard: Guard;
}) {
  const r = Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

  r.get('/template.xlsx', deps.guard('TA'), async (_req, res) => {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="ta-schedule-template.xlsx"');
    res.send(await buildTemplate());
  });

  r.post(
    '/',
    deps.guard('TA'),
    (req, res, next) =>
      upload.single('file')(req, res, (err: unknown) => {
        if (err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE')
          return next(new FileTooLargeError('over 5 MB'));
        next(err);
      }),
    async (req, res) => {
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Attach the schedule as "file"');
      const rows = await parseSpreadsheet(req.file.buffer, req.file.originalname);
      const result = await deps.importer.importSchedule(
        { rows, source: 'UPLOAD', fileName: req.file.originalname },
        actorOf(req),
      );
      res.status(201).json(result);
    },
  );

  r.get('/', deps.guard('TA'), async (_req, res) => {
    res.json({ batches: await deps.batches.list() });
  });

  r.get('/:id', deps.guard('TA'), async (req, res) => {
    const batch = await deps.batches.findById(String(req.params.id));
    if (!batch) throw new NotFoundError('Import not found');
    res.json(batch);
  });

  return r;
}
