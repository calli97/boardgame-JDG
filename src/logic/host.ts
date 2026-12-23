// Lo que el host agrega desde la 0.4.3 y todavía no está en los tipos del SDK
// publicado: quién es el admin y sacar de la partida a quien se desconectó.
import type { GameLogic, GameStatus, MoveContext, MoveResult, PlayerID, ViewContext } from "@boardgames/protocol";

/** `admin` lo pone el servidor: no se puede falsear desde el navegador. */
export const isAdmin = (ctx: ViewContext): boolean => (ctx as ViewContext & { admin?: boolean }).admin === true;

/** Con `adminMoves`, el host le pasa a `move` las jugadas del admin aunque no sea su turno. */
export type Status = GameStatus & { adminMoves?: boolean };

export interface Logic<S, M, V> extends GameLogic<S, M, V> {
  /** Saca a un jugador: la partida sigue sin él. Lo pide el admin. */
  remove(state: S, player: PlayerID, ctx: MoveContext): MoveResult<S>;
}
