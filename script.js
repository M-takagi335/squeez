"use strict";

const SETTINGS = {
  initialHp: 20,
  maxHp: 20,
  rows: 6,
  columns: 6,
  extraAttempts: 1,
  basicDamage: 2,
  mismatchDelay: 1000,
  matchDelay: 350,
  cards: {
    attack: { name: "攻撃", icon: "⚔️", pairs: 12, power: 4 },
    guard: { name: "防御", icon: "🛡️", pairs: 3, power: 4 },
    heal: { name: "回復", icon: "❤️", pairs: 3, power: 4 },
  },
};

function createGame(config, onChange, random = Math.random) {
  const types = Object.entries(config.cards);
  let state;
  let timer;

  function start() {
    clearTimeout(timer);
    timer = undefined;
    const deck = types.flatMap(([type, card]) => Array(card.pairs * 2).fill(type));
    if (deck.length !== config.rows * config.columns) {
      throw new Error("盤面サイズとカードの合計枚数を一致させてください。");
    }
    for (let index = deck.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [deck[index], deck[other]] = [deck[other], deck[index]];
    }
    state = {
      board: deck,
      remaining: deck.length,
      players: [1, 2].map(number => ({
        name: `プレイヤー${number}`,
        hp: config.initialHp,
        barrier: 0,
        hand: Object.fromEntries(types.map(([type]) => [type, 0])),
      })),
      turn: 0,
      turnNumber: 1,
      phase: deck.length ? "memory" : "battle",
      open: [],
      attempts: 0,
      log: ["対戦開始。プレイヤー1のターン。"],
    };
    onChange(state);
  }

  function log(message) {
    state.log.unshift(message);
    state.log.length = Math.min(state.log.length, 6);
  }

  function flip(index) {
    if (state.phase !== "memory" || !state.board[index] || state.open.includes(index)) return;
    state.open.push(index);
    if (state.open.length === 2) {
      state.phase = "resolve";
      state.attempts++;
      const [first, second] = state.open;
      const type = state.board[first];
      const match = type === state.board[second];
      timer = setTimeout(() => {
        timer = undefined;
        const player = state.players[state.turn];
        if (match) {
          state.board[first] = null;
          state.board[second] = null;
          state.remaining -= 2;
          player.hand[type]++;
          log(`${player.name}が${config.cards[type].name}カードを獲得。`);
        } else {
          log(`${player.name}はペアを揃えられなかった。`);
        }
        state.open = [];
        state.phase = match && state.remaining && state.attempts <= config.extraAttempts
          ? "memory" : "battle";
        onChange(state);
      }, match ? config.matchDelay : config.mismatchDelay);
    }
    onChange(state);
  }

  function damage(target, amount) {
    const absorbed = Math.min(target.barrier, amount);
    const lost = Math.min(target.hp, amount - absorbed);
    target.barrier -= absorbed;
    target.hp -= lost;
    return [absorbed, lost];
  }

  function battle(action, playerIndex, turnNumber) {
    if (state.phase !== "battle" || state.turn !== playerIndex || state.turnNumber !== turnNumber) return;
    const player = state.players[playerIndex];
    const target = state.players[1 - playerIndex];
    const card = config.cards[action];
    if (action === "basic") {
      if (state.remaining) return;
    } else if (action !== "pass") {
      if (!card || !player.hand[action]) return;
      player.hand[action]--;
    }

    if (action === "attack" || action === "basic") {
      const [absorbed, lost] = damage(target, card?.power ?? config.basicDamage);
      const label = card ? "攻撃カードを使用" : "基本攻撃";
      log(`${player.name}が${label}。相手のHP −${lost}、バリア −${absorbed}。`);
    } else if (action === "guard") {
      player.barrier += card.power;
      log(`${player.name}のバリア ＋${card.power}。`);
    } else if (action === "heal") {
      const restored = Math.min(card.power, config.maxHp - player.hp);
      player.hp += restored;
      log(`${player.name}のHP ＋${restored}。`);
    } else {
      log(`${player.name}はカードを使わずにターンを終了。`);
    }

    if (target.hp === 0) {
      state.phase = "finished";
      log(`${player.name}の勝利！`);
    } else {
      state.turn = 1 - playerIndex;
      state.turnNumber++;
      state.attempts = 0;
      state.phase = state.remaining ? "memory" : "battle";
    }
    onChange(state);
  }

  return { start, flip, battle };
}

function mountGame() {
  const byId = id => document.getElementById(id);
  const board = byId("board");
  const types = Object.entries(SETTINGS.cards);
  const result = byId("result");
  const game = createGame(SETTINGS, render);
  const panels = [byId("player-1"), byId("player-2")].map((panel, index) => {
    panel.innerHTML = `
      <div class="player-top"><h2>プレイヤー${index + 1}</h2><span class="turn-marker" hidden>現在のターン</span></div>
      <div class="stats"><span class="hp-text"></span><span class="barrier"></span></div>
      <progress class="hp" aria-label="HP"></progress>
      <div class="hand" aria-label="公開手札"></div>`;
    const hand = panel.querySelector(".hand");
    const cards = types.map(([type, card]) => {
      const slot = document.createElement("div");
      slot.className = `hand-card ${type}`;
      slot.innerHTML = `<span aria-hidden="true">${card.icon}</span> <span>${card.name} <b>0</b></span><button>使う</button>`;
      hand.append(slot);
      return { type, count: slot.querySelector("b"), button: slot.querySelector("button") };
    });
    return { panel, cards };
  });

  board.style.setProperty("--columns", SETTINGS.columns);
  const cells = Array.from({ length: SETTINGS.rows * SETTINGS.columns }, (_, index) => {
    const button = document.createElement("button");
    button.addEventListener("click", () => game.flip(index));
    board.append(button);
    return button;
  });

  function render(state) {
    const { turn, turnNumber } = state;
    const active = state.players[state.turn];
    const inBattle = state.phase === "battle";
    const finished = state.phase === "finished";
    const phaseText = {
      memory: state.open.length ? "別のカードをめくる" : state.attempts ? "追加の神経衰弱" : "神経衰弱",
      resolve: "ペア判定中",
      battle: "バトル",
      finished: "対戦終了",
    };
    byId("phase").textContent = `${active.name} · ${phaseText[state.phase]}`;
    byId("remaining").textContent = `残り ${state.remaining} 枚`;
    cells.forEach((button, index) => {
      const type = state.board[index];
      const face = state.open.includes(index) ? SETTINGS.cards[type] : null;
      button.className = face ? `tile revealed ${type}` : "tile";
      button.hidden = !type;
      button.disabled = state.phase !== "memory" || Boolean(face) || !type;
      button.textContent = type ? face?.icon ?? "？" : "";
      button.setAttribute("aria-label", `${index + 1}枚目 ${face?.name ?? "裏向き"}`);
    });
    panels.forEach(({ panel, cards }, index) => {
      const player = state.players[index];
      const current = index === state.turn && !finished;
      panel.classList.toggle("current", current);
      panel.querySelector(".turn-marker").hidden = !current;
      panel.querySelector(".hp-text").textContent = `HP ${player.hp} / ${SETTINGS.maxHp}`;
      panel.querySelector(".barrier").textContent = `🛡️ バリア ${player.barrier}`;
      const gauge = panel.querySelector(".hp");
      gauge.max = SETTINGS.maxHp;
      gauge.value = player.hp;
      cards.forEach(({ type, count, button }) => {
        count.textContent = `×${player.hand[type]}`;
        button.hidden = !current;
        button.disabled = !inBattle || !current || !player.hand[type];
        button.setAttribute("aria-label", `${SETTINGS.cards[type].name}カードを使う`);
        button.onclick = event => {
          if (event.detail <= 1) game.battle(type, index, turnNumber);
        };
      });
    });

    const basic = byId("basic");
    basic.hidden = state.remaining > 0;
    basic.disabled = !inBattle;
    basic.textContent = `基本攻撃（${SETTINGS.basicDamage}）`;
    basic.onclick = event => {
      if (event.detail <= 1) game.battle("basic", turn, turnNumber);
    };
    const pass = byId("pass");
    pass.disabled = !inBattle;
    pass.onclick = event => {
      if (event.detail <= 1) game.battle("pass", turn, turnNumber);
    };
    byId("log").replaceChildren(...state.log.map(message => {
      const item = document.createElement("li");
      item.textContent = message;
      return item;
    }));
    if (finished) {
      byId("winner").textContent = `${active.name}の勝利！`;
      result.showModal();
    }
  }

  const rules = byId("rules");
  byId("rules-content").innerHTML = `
    <p>1台の端末で交互に操作します。両者の初期HPは${SETTINGS.initialHp}です。相手のHPを0にすると勝利です。</p>
    <p>盤面から2枚めくり、同じ種類なら手札に1枚追加します。最初のペアが揃うと、追加で最大${SETTINGS.extraAttempts}回挑戦できます。</p>
    <ul>
      <li>⚔️ 攻撃は相手に${SETTINGS.cards.attack.power}ダメージ。バリアから先に差し引きます。</li>
      <li>🛡️ 防御は自分のバリアを${SETTINGS.cards.guard.power}増加。バリアは持ち越せます。</li>
      <li>❤️ 回復は自分のHPを${SETTINGS.cards.heal.power}回復。上限は${SETTINGS.maxHp}です。</li>
    </ul>
    <p>バトルでは手札を1枚使うか、ターンを終了します。盤面が空になると神経衰弱を省略し、基本攻撃（${SETTINGS.basicDamage}ダメージ）も選べます。</p>`;
  byId("rules-button").onclick = () => rules.showModal();
  const restart = () => {
    result.close();
    game.start();
  };
  byId("restart").onclick = restart;
  byId("rematch").onclick = restart;
  game.start();
}

if (typeof document !== "undefined") mountGame();
