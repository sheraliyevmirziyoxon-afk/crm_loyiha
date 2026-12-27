import { ArgumentsHost, BadRequestException, Catch, ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../../generated/prisma/client.js';

/** Prisma xatolarini 500 o'rniga tushunarli HTTP javobiga aylantiradi. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
    catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
        super.catch(this.toHttp(exception) ?? exception, host);
    }

    private toHttp(exception: Prisma.PrismaClientKnownRequestError): HttpException | null {
        switch (exception.code) {
            case 'P2002': {
                const fields = this.uniqueFields(exception);
                return new ConflictException(`Already exists with this ${fields || 'value'}`);
            }
            case 'P2003':
                return new BadRequestException('Related record does not exist');
            case 'P2020':
                return new BadRequestException('Value is out of range');
            case 'P2025':
                return new NotFoundException('Record not found');
            default:
                return null;
        }
    }

    private uniqueFields(exception: Prisma.PrismaClientKnownRequestError) {
        const meta = exception.meta as any;
        const constraint = meta?.driverAdapterError?.cause?.constraint;
        const fields: string[] = constraint?.fields ?? (Array.isArray(meta?.target) ? meta.target : []);
        if (fields.length) {
            return fields.map((field) => field.replaceAll('"', '')).join(', ');
        }
        // "Teachers_phone_key" -> "phone"
        const index: string = constraint?.index ?? '';
        return index.replace(/^[^_]+_/, '').replace(/_key$/, '');
    }
}
