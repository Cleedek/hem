# Hẻm

**Keep a small family stocked.** A cozy daily game for Reddit, set in a tiny kitchen at the end of a Vietnamese alley.

*Hẻm* (say "hem") means "alley" in Vietnamese. Every morning a delivery arrives. You pack it into the fridge and onto the shelf, order what the family needs tomorrow, and share what you can spare with the alley. In the evening the family sits down to eat whatever is really in your kitchen. A day takes about two or three minutes.

Everyone on Reddit plays the same day, with the same event, the same market special and the same shapes of fruit and vegetables. So the comments are full of people comparing the same puzzle.

---

## How to play

### 1. Morning

A short report tells you what happened overnight. You see how much water and gas the family used, what got eaten, what spoiled, and the **event of the day** (the same for every player). Events show up as coloured cards.

| Event | What it does |
| --- | --- |
| Quiet day | Nothing special |
| Heat | Water drains twice as fast tonight |
| Downpour | Water and gas ordered today arrive a day late |
| Power cut | Fruit and vegetables lose an extra day of freshness |
| Guests | Rice, eggs and coffee go twice as fast, and a guest joins dinner |
| Market sale | Fruit and vegetables are half price |

Some nights bring a surprise, like an envelope from Auntie, money found in old trousers, a winning lottery ticket, a present from a neighbour, or something less welcome, such as ants on the shelf or a leaking barrel.

### 2. Unpack the delivery

Yesterday's order waits in a box. **Drag each item** (finger or mouse) into the **fridge** or onto the **shelf**. Every item has its own shape, like a block puzzle, and things can't overlap.

- Fresh food (meat, eggs, fruit, vegetables) goes in the fridge. Dry food (rice, noodles, coffee, fish sauce) goes on the shelf.
- Once wine or a cat food pouch has been opened, it has to move to the fridge, or it spoils overnight.
- Fill a row from wall to wall for a small money bonus.
- Don't need something? Drag it to "Sell to a neighbour" to get some money back.

### 3. Order for tomorrow

You get a daily budget of **150,000 đồng**. Spend it wisely.

- **Water** (a 20-litre barrel, lasts 5 days) and **gas** (lasts 14 days) cost the most, but run out of them and the family suffers.
- **Fruit and vegetables** are cheap but spoil within a few days. Each square of a piece is one portion, and the family eats three portions a day.
- **Today's special** (fish, mango, avocado and more) makes dinner feel like an occasion.
- Every family member has a **craving** each day. Dad wants coffee or beer, Mum vegetables or dragon fruit, and the daughter noodles or eggs. The order screen shows tomorrow's cravings.
- Don't forget the two cats, **Bánh Mì** and **Poki**. They need kibble or pouches, and treats make them extra happy.

### 4. The alley

The whole subreddit shares one alley. **Give** a spare item to the shared alley storage and **vote** on what the alley orders next. If you vote with the majority, you get a small reward the next morning.

### 5. Dinner

The family (Dad, Mum, their daughter and the two cats) sits down to eat. The plates show what is really in your kitchen. Run out of something and they notice. Faces turn sad and someone comments on it. Everyone has a mood from 0 to 5 dots, and when the whole family is at 5, you get a bonus every morning.

### 6. Day card

Your day gets a score out of **100**, with 20 points for each of these.

1. Nothing ran out
2. Delivery unpacked
3. Nothing spoiled
4. Gave to the alley
5. Something special at home

The card also shows your **water streak** (days in a row with water), tomorrow's event, how the rest of the alley did, and a small picture of your kitchen made of coloured squares. You can **share it as a comment** on the post.

A new day starts at **midnight UTC** for everyone in the world, and the game posts a fresh daily post on its own.

---

## Don't let the family go hungry

The family can last **3 mornings without water** and **4 nights without food**. Warnings appear before that, first a notice and then a "last warning". If it happens, the game ends gently and you start a new kitchen. Your record, your living room and your collections carry over. If the cats go hungry, they move in with the neighbours for a while and come back once there is cat food again.

---

## Reasons to come back tomorrow

- **Streak gifts.** Reach 3, 7, 14, 30, 50, 75 and 100 days with water to earn presents for the living room. There is a wall clock, a woven rug, string lights, a songbird, a silk lantern, a bronze drum and a golden cat.
- **Album.** Collect cat moments (where the cats sit or sleep at dinner), specials you have tasted, achievements and your records.
- **Upgrades.** Make the fridge and shelf bigger, get a bigger water barrel or gas canister, decorate the room where the family eats, or throw a **family feast** with red lanterns and a full table.
- **An old neighbour** from the end of the alley sometimes knocks at the door. Invite him in for dinner and he leaves a thank-you under his bowl.
- **Music.** Several soundtracks to choose from, and more arrive as vinyl records from next door.
- **The street outside.** A separate switch next to the music plays the sounds of a Vietnamese street, with scooters, a rooster now and then and, on some days, a vendor rolling past with a loudspeaker.
- **Solo mode.** Finished today's game? Keep playing a copy of your kitchen as many days as you like, against a clock with a speed bonus. Solo play never touches your streak or the daily game.

---

## Good to know

- **Ten languages.** English, Czech, Dutch, French, German, Italian, Portuguese, Romanian, Spanish and Vietnamese. Change it in the menu.
- **Dark mode** and a volume control are in the menu too.
- **Made for phones**, played upright, but it works with a mouse on a computer as well.
- Every picture is drawn in code, and the music and sound effects are made in the browser. The only recordings are the street sounds, and their authors are credited in the game (Credits, at the foot of the menu).
- **Free, made by one person.** "Hẻm and me" in the menu has an optional tip in Reddit Gold. A tip unlocks nothing and changes nothing in the game, it only puts a ♥ Hẻm supporter flair next to your name as a thank-you. The same card says a few words about the maker and links to his work, and "Made with ♥ by Cleedek in Vietnam" on the title screen opens it too. Terms, Privacy and Credits are at the foot of the menu. [Terms](https://www.cleedek.com/hem/terms) · [Privacy](https://www.cleedek.com/hem/privacy)

---

## Built with

Devvit Web (Reddit's platform for games inside posts), TypeScript and Vite, with no game engine. The server uses Hono and Redis for saves, the shared alley, streaks and the leaderboard.

To run it yourself, use `npm install`, then `npm run local` to play in a browser, or `npm run dev` to try it on Reddit.
