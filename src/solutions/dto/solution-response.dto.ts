import { SolutionView } from '../solution.model.js';

export class SolutionResponseDto {
  id: number;
  substanceName: string;
  description: string;
  molarConcentration: number | null;
  ph: number | null;
  imageUrl: string | null;
  videoUrl: string | null;
  likesCount: number;
  isLiked: 0 | 1;
  isCreator: 0 | 1;
  feedPosition?: number;
}

export function toSolutionResponse(view: SolutionView, currentUserId?: number): SolutionResponseDto {
  return {
    id: view.id,
    substanceName: view.substanceName,
    description: view.description,
    molarConcentration: view.molarConcentration,
    ph: view.ph,
    imageUrl: view.imageUrl,
    videoUrl: view.videoUrl,
    likesCount: view.likesCount,
    isLiked: currentUserId !== undefined && view.likedBy.includes(currentUserId) ? 1 : 0,
    isCreator: currentUserId !== undefined && view.creatorId === currentUserId ? 1 : 0,
  };
}
