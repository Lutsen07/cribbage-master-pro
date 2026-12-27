# Landlord preview improvements

Rules, rents, cards, prices, and `js/engine.js` stay unchanged. Batch 1 is the planned small-fix batch. Later batches lead with changes a family would notice right away. Small fixes stay at or under about 10 of the 50.

| # | Area | Improvement | Why | Status | PR |
| --- | --- | --- | --- | --- | --- |
| 1 | Saves | Remember a dismissed recap across reload (`recapSeenTurn`) | A reload currently shows the same recap again | done | #15 |
| 2 | Board | Close the empty gap under the B. & O. price at 1024 | The price sits high, with a blank band under it | done | #15 |
| 3 | Graphics | Restore 40px icons on empty corners | A later CSS rule shrinks every corner icon to 20px | done | #15 |
| 4 | Tests | Wait for `#history-recap` in `r13-history-recap.mjs` | The test reads the recap before it paints under load | done | #15 |
| 5 | Accessibility | Focus Continue when the recap opens | The recap can be dismissed without hunting for the bar | done | #15 |
| 6 | Flow | Escape closes the History sheet | A large sheet should close without aiming at Close | done | #15 |
| 7 | Start | Polished start screen with a lit board preview and big Play button | The first screen should feel like a finished game | done | #17 |
| 8 | Setup | Token picking with large cast pieces, colors, and names | Families choose a piece before the first roll | done | #17 |
| 9 | Dice | Juicier dice roll with weight, bounce, and a clear total | The roll is the moment everyone watches | done | #17 |
| 10 | Camera | Smooth zoom onto the landing space, then back to the full board | Landing should feel like the board noticed | done | #18 |
| 11 | Cards | Full card-draw reveal with a flip, deck color, and readable text | Chance and Community Chest should feel like an event | done | #18 |
| 12 | Buy | Signature buy animation: deed slides in, cash flies, owner color stamps the space | Buying is the heart of the game | done | #18 |
| 13 | Build | House drop and hotel rise animations on the street | Building should be visible from across the table | done | #18 |
| 14 | Auction | Animated auction stage with bids, passes, and a winning stamp | Auctions are currently a plain sheet | done | #19 |
| 15 | Trade | Two-sided trade table with both offers visible at once | Families need to see what each person gives | done | #19 |
| 16 | Turn | Clear end-of-turn flow: what happened, then a big End turn | Pass-and-play stalls when the next step is unclear | done | #19 |
| 17 | Win | Game-over celebration with winner art, stats, and a rematch button | The last moment should feel like a finish | done | #20 |
| 18 | Bust | Bankruptcy scene with the original cast, then the board settles | Going out should be dramatic and then calm | done | #20 |
| 19 | Board | Richer board art, warmer lighting, and a deeper table edge | The board should look like a crafted object | done | #22 |
| 20 | Sound | Ambient table sound and light music, with mute | A quiet room still feels like game night | done | #23 |
| 21 | Feel | Haptic-style button press, dice thud, and cash tick | Touches should answer back | done | #23 |
| 22 | Jail | Jail arrival and release scenes with the bars and the cast | Jail is a story beat, not just a label | done | #20 |
| 23 | Rent | Rent moment: payer cash drops, owner cash rises, amount stays on screen | Money moving is the drama | done | #18 |
| 24 | GO | Passing GO sends a $200 burst along the corner | The salary should be seen, not only logged | done | #18 |
| 25 | Hotels | Hotel placement gets its own short scene | A hotel is rarer than a house | done | #23 |
| 26 | Board | Owned streets glow in the owner's color without covering the name | A glance should show who owns the block | done | #22 |
| 27 | Setup | Player count and Free Parking choice as large illustrated cards | Setup should be obvious on a shared iPad | done | #23 |
| 28 | Dice | Doubles callout with a second-roll prompt | Doubles are easy to miss in the banner | done | #17 |
| 29 | Cards | Keep-card moment for Get Out of Jail Free | The card should land in the player's tray | done | #20 |
| 30 | Auction | Bid chips that stack as the price climbs | The rising price should be visible | done | #19 |
| 31 | Win | End-game stats: turns, rent collected, biggest deal | Families like to argue about the game afterward | done | #20 |
| 32 | Camera | Gentle pan that follows the moving token | The hop is easy to lose on a large board | done | #22 |
| 33 | Sound | Distinct sounds for buy, rent, jail, card, and win | Each event should be recognizable with eyes off the board | done | #23 |
| 34 | Start | Resume card showing whose turn it is and the turn number | Coming back to a saved game should feel immediate | done | #23 |
| 35 | Board | Night-table lighting that keeps every label readable | Richer art must not hide prices or names | done | #22 |
| 36 | Trade | Confirm step with both players' tokens and a final handshake | A trade should not complete on a stray tap | done | #19 |
| 37 | Turn | Pass-the-iPad screen with the next player's token and color | The handoff is the pass-and-play ritual | done | #19 |
| 38 | Build | Even-build guide that lights the streets still needing a house | Families ask which street can take the next house | done | #24 |
| 39 | Graphics | Token shadows and a small landing bounce | Pieces should sit on the board, not float | done | #22 |
| 40 | Win | Confetti and the winner's token, skipped when Fewer animations is on | The celebration should still respect that setting | done | #20 |
| 41 | Accessibility | Setup buttons say “4 players” and “Free Parking pot: off” | VoiceOver currently reads only “4” and “Off” | done | #24 |
| 42 | UI | Keep the turn banner one line at 1024 in WebKit | The banner renders taller in WebKit than in Chromium | done | #24 |
| 43 | Auction | Remove the duplicate Bid and Pass buttons if both copies are real | Auction actions may appear in the sheet and the action column | done | #19 |
| 44 | Board | Corner scenes for GO, Jail, Free Parking, and Go To Jail | The four corners should look finished | done | #22 |
| 45 | Bugs | Open sheets sit above every board animation | History opened during a build can be covered by the animation | done | #18 |
| 46 | Bugs | Change the dice prompt whenever rolling is not allowed | During trade confirm the dice still say “Tap the dice to roll” | done | #15 |
| 47 | Accessibility | Dice readout contrast at least 4.5:1 | Cream text on the light-blue sky is about 2.25:1 | done | #17 |
| 48 | Flow | Show a tap-to-skip hint, and speed up long token walks | A walk can take 3–7 seconds with no hint | done | #17 |
| 49 | Accessibility | Banner and prompt use aria-live=polite | VoiceOver is not told about turn or prompt changes | done | #24 |
| 50 | UI | Build-sheet property names stay on one line at 1024 | Names currently wrap onto 2–3 lines | done | #24 |
