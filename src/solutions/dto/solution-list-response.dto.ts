import { SolutionResponseDto } from './solution-response.dto.js';

export class SolutionListResponseDto {
  data: SolutionResponseDto[];
  total: number;
  page: number;
  limit: number;
}