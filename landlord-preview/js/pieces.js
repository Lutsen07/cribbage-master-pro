import { tokenSvg } from "./tokens.js?v=polish";

/** Standing 3D piece. Color is the player color. */
export function pieceHtml(player, hopping, live) {
  return `<span class="tok piece${hopping ? " hop" : ""}${live ? " live" : ""}" style="--pc:${player.color};border-color:${player.color}" data-piece="${player.id}">
    <span class="piece-shadow"></span>
    <span class="piece-plinth"></span>
    <span class="piece-body">${tokenSvg(player.token)}</span>
  </span>`;
}
