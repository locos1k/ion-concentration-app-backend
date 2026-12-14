import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export const MAX_PAGE_LIMIT = 100;

export class SolutionFiltersDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({})
  @Min(0)
  min?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({})
  @Min(0)
  max?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_LIMIT)
  limit: number = 12;
}
