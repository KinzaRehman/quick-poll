const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PEOPLE = ['dagi', 'su', 'chanely', 'thay', 'lucious', 'maya', 'cam', 'kinza'];

// Polling rounds. Each round has a title (the reason, e.g. "Choose the demo"),
// its own votes, and saved results once closed. The last round is the open one.
let nextId = 1;
const rounds = [];

function startRound(title) {
  const round = {
    id: nextId++,
    title: title || 'Round ' + nextId,
    votes: {}, // { voterName: choiceName }
    createdAt: new Date().toISOString(),
    closedAt: null,
  };
  rounds.push(round);
  return round;
}

startRound('Round 1');

const current = () => rounds[rounds.length - 1];

function tallyOf(round) {
  const tally = {};
  for (const p of PEOPLE) tally[p] = 0;
  for (const choice of Object.values(round.votes)) tally[choice] += 1;
  return tally;
}

function roundView(round) {
  return {
    id: round.id,
    title: round.title,
    tally: tallyOf(round),
    voted: Object.keys(round.votes),
    totalVotes: Object.keys(round.votes).length,
    totalPeople: PEOPLE.length,
    createdAt: round.createdAt,
    closedAt: round.closedAt,
  };
}

app.get('/api/people', (req, res) => {
  res.json({ people: PEOPLE });
});

app.get('/api/state', (req, res) => {
  res.json({
    current: roundView(current()),
    history: rounds.slice(0, -1).map(roundView).reverse(), // past rounds, newest first
  });
});

// Kept for compatibility: results of the current round.
app.get('/api/results', (req, res) => {
  res.json(roundView(current()));
});

app.post('/api/vote', (req, res) => {
  const voter = String(req.body.voter || '').toLowerCase();
  const choice = String(req.body.choice || '').toLowerCase();

  if (!PEOPLE.includes(voter)) {
    return res.status(400).json({ error: 'Pick who you are first.' });
  }
  if (!PEOPLE.includes(choice)) {
    return res.status(400).json({ error: 'Pick someone to vote for.' });
  }
  if (voter === choice) {
    return res.status(400).json({ error: "You can't vote for yourself." });
  }

  const round = current();
  const changed = Boolean(round.votes[voter]);
  round.votes[voter] = choice;
  res.json({ ok: true, changed });
});

app.post('/api/unvote', (req, res) => {
  const voter = String(req.body.voter || '').toLowerCase();
  if (!PEOPLE.includes(voter)) {
    return res.status(400).json({ error: 'Unknown person.' });
  }
  delete current().votes[voter];
  res.json({ ok: true });
});

// Save the current round's results and start a fresh round with a new title.
app.post('/api/rounds/new', (req, res) => {
  const title = String(req.body.title || '').trim().slice(0, 80);
  if (!title) {
    return res.status(400).json({ error: 'Give the new round a title, like "Who presents".' });
  }
  current().closedAt = new Date().toISOString();
  const round = startRound(title);
  res.json({ ok: true, current: roundView(round) });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Quick poll running on ${PORT}`));
