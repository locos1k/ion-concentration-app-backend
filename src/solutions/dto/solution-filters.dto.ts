import { Type } from 'class-transformer';
import { IsNumber, IsOptional, Min } from 'class-validator';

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
}
