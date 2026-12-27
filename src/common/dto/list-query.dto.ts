import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Id } from './validators.js';

export class ListQueryDto {
    @ApiPropertyOptional({ default: 1 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(1_000_000)
    page: number = 1;

    @ApiPropertyOptional({ default: 20, maximum: 100 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit: number = 20;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    @MaxLength(100)
    search?: string;

    @ApiPropertyOptional({ enum: ['active', 'inactive'], default: 'active' })
    @IsIn(['active', 'inactive'])
    status: 'active' | 'inactive' = 'active';
}

export class BranchListQueryDto extends ListQueryDto {
    @ApiPropertyOptional()
    @IsOptional()
    @Id()
    branch_id?: number;
}

/** Qidiruv so'zi berilgan ustunlardan birida uchrasa mos keladi. */
export function searchWhere(search: string | undefined, ...fields: string[]) {
    const term = search?.trim();
    return term
        ? { OR: fields.map((field) => ({ [field]: { contains: term, mode: 'insensitive' as const } })) }
        : {};
}

export function pageArgs({ page, limit }: ListQueryDto) {
    return { skip: (page - 1) * limit, take: limit, orderBy: { id: 'desc' as const } };
}

export function pageResult<T>(data: T[], total: number, { page, limit }: ListQueryDto) {
    return {
        success: true,
        data,
        meta: { total, page, limit, pages: Math.ceil(total / limit) },
    };
}
