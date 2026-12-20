// The piece the player is playing along with, if any. Set when the piece player starts playing, cleared
// when its screen closes. The Ask card reads it so that what was played can be tagged with a bar.
import type { Piece } from '../core/piece.ts';

let following: Piece | null = null;
export const setFollowing = (p: Piece | null): void => { following = p; };
export const getFollowing = (): Piece | null => following;
