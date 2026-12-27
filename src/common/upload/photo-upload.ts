import { applyDecorators, CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor, UnsupportedMediaTypeException, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import { mkdirSync } from 'fs';
import { unlink } from 'fs/promises';
import { diskStorage } from 'multer';
import { basename, extname, join } from 'path';
import { catchError, from, mergeMap, Observable, throwError } from 'rxjs';

export const UPLOADS_DIR = join(process.cwd(), 'src', 'uploads');

// SVG ataylab yo'q: ichida skript bo'lishi mumkin
const PHOTO_TYPES: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
};
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export async function removePhoto(filename?: string | null) {
    if (!filename) {
        return;
    }
    await unlink(join(UPLOADS_DIR, basename(filename))).catch((error) => {
        if (error.code !== 'ENOENT') {
            new Logger('PhotoUpload').error(error.message);
        }
    });
}

/** So'rov xato bilan tugasa (validatsiya, takroriy telefon...), yuklangan rasmni o'chiradi. */
@Injectable()
class RemovePhotoOnError implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
        const { file } = context.switchToHttp().getRequest();
        return next.handle().pipe(
            catchError((error) =>
                from(removePhoto(file?.filename)).pipe(mergeMap(() => throwError(() => error))),
            ),
        );
    }
}

/** Multipart so'rovdagi ixtiyoriy `photo` maydonini qabul qiladi. */
export function PhotoUpload() {
    mkdirSync(UPLOADS_DIR, { recursive: true });
    return applyDecorators(
        ApiConsumes('multipart/form-data'),
        UseInterceptors(
            FileInterceptor('photo', {
                storage: diskStorage({
                    destination: UPLOADS_DIR,
                    filename: (_req, file, cb) =>
                        cb(null, randomUUID() + extname(file.originalname).toLowerCase()),
                }),
                limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
                fileFilter: (_req, file, cb) => {
                    if (PHOTO_TYPES[extname(file.originalname).toLowerCase()] !== file.mimetype) {
                        cb(new UnsupportedMediaTypeException('Photo must be jpg, jpeg, png or webp'), false);
                        return;
                    }
                    cb(null, true);
                },
            }),
            RemovePhotoOnError,
        ),
    );
}
