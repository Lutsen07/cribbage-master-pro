import { tokenSvg } from "./tokens.js?v=polish9w";

/** Standing 3D piece. Color is the player color. */
export function pieceHtml(player, hopping, live) {
  return `<span class="tok piece${player.inJail ? " jailed" : ""}" style="--pc:${player.color};border-color:${player.color}" data-piece="${player.id}">
    <span class="piece-shadow"></span>
    <span class="piece-bob${hopping ? " hop" : ""}${live ? " live" : ""}">
      <span class="piece-plinth"></span>
      <span class="piece-body">${tokenSvg(player.token)}</span>
    </span>
  </span>`;
}
