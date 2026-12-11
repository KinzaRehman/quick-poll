const express = require('express');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Poll maker. Each poll has a title, options, and settings:
// - identify: voters first say who they are (picking from the options)
// - allowSelf: when identify is on, whether they may vote for themselves
// Each poll has rounds; closing a round saves its results and starts a fresh one.
const polls = new Map();

function newId() {
  return crypto.randomBytes(4).toString('hex');
}

function startRound(poll, title) {
  const round = {
    id: poll.nextRoundId++,
    title: title || poll.title,
    votes: {}, // { voterKey: choice }
    createdAt: new Date().toISOString(),
    closedAt: null,
  };
  poll.rounds.push(round);
  return round;
}

const current = poll => poll.rounds[poll.rounds.length - 1];

function tallyOf(poll, round) {
  const tally = {};
  for (const o of poll.options) tally[o] = 0;
  for (const choice of Object.values(round.votes)) {
    if (choice in tally) tally[choice] += 1;
  }
  return tally;
}

function roundView(poll, round) {
  return {
    id: round.id,
    title: round.title,
    tally: tallyOf(poll, round),
    voted: poll.identify ? Object.keys(round.votes) : [],
    totalVotes: Object.keys(round.votes).length,
    totalPeople: poll.identify ? poll.options.length : null,
    createdAt: round.createdAt,
    closedAt: round.closedAt,
  };
}

function pollView(poll) {
  return {
    id: poll.id,
    title: poll.title,
    options: poll.options,
    identify: poll.identify,
    allowSelf: poll.allowSelf,
    current: roundView(poll, current(poll)),
    history: poll.rounds.slice(0, -1).map(r => roundView(poll, r)).reverse(),
  };
}

function getPoll(req, res) {
  const poll = polls.get(req.params.id);
  if (!poll) {
    res.status(404).json({ error: 'Poll not found. It may have expired.' });
    return null;
  }
  return poll;
}

app.post('/api/polls', (req, res) => {
  const title = String(req.body.title || '').trim().slice(0, 120);
  const options = [...new Set(
    (Array.isArray(req.body.options) ? req.body.options : [])
      .map(o => String(o).trim().slice(0, 60))
      .filter(Boolean)
  )];
  const identify = Boolean(req.body.identify);
  const allowSelf = Boolean(req.body.allowSelf);

  if (!title) return res.status(400).json({ error: 'Give your poll a title or question.' });
  if (options.length < 2) return res.status(400).json({ error: 'Add at least 2 options, one per line.' });
  if (options.length > 40) return res.status(400).json({ error: 'Keep it to 40 options or fewer.' });

  const poll = {
    id: newId(),
    title,
    options,
    identify,
    allowSelf,
    rounds: [],
    nextRoundId: 1,
    createdAt: new Date().toISOString(),
  };
  startRound(poll, title);
  polls.set(poll.id, poll);
  res.json({ ok: true, id: poll.id });
});

app.get('/api/polls', (req, res) => {
  const list = [...polls.values()].map(p => ({
    id: p.id,
    title: current(p).title,
    totalVotes: Object.keys(current(p).votes).length,
    createdAt: p.createdAt,
  })).reverse();
  res.json({ polls: list });
});

app.get('/api/polls/:id/state', (req, res) => {
  const poll = getPoll(req, res);
  if (poll) res.json(pollView(poll));
});

app.post('/api/polls/:id/vote', (req, res) => {
  const poll = getPoll(req, res);
  if (!poll) return;
  const voter = String(req.body.voter || '').trim();
  const choice = String(req.body.choice || '').trim();

  if (!poll.options.includes(choice)) {
    return res.status(400).json({ error: 'Pick one of the options.' });
  }
  if (poll.identify) {
    if (!poll.options.includes(voter)) {
      return res.status(400).json({ error: 'Pick who you are first.' });
    }
    if (!poll.allowSelf && voter === choice) {
      return res.status(400).json({ error: "You can't vote for yourself in this poll." });
    }
  } else if (!voter) {
    return res.status(400).json({ error: 'Missing voter id.' });
  }

  const round = current(poll);
  const changed = Boolean(round.votes[voter]);
  round.votes[voter] = choice;
  res.json({ ok: true, changed });
});

app.post('/api/polls/:id/unvote', (req, res) => {
  const poll = getPoll(req, res);
  if (!poll) return;
  const voter = String(req.body.voter || '').trim();
  delete current(poll).votes[voter];
  res.json({ ok: true });
});

app.post('/api/polls/:id/rounds/new', (req, res) => {
  const poll = getPoll(req, res);
  if (!poll) return;
  const title = String(req.body.title || '').trim().slice(0, 120);
  if (!title) {
    return res.status(400).json({ error: 'Give the new round a title.' });
  }
  current(poll).closedAt = new Date().toISOString();
  startRound(poll, title);
  res.json({ ok: true, state: pollView(poll) });
});

// Poll pages and home all serve the same app; the client routes by path.
app.get(['/', '/p/:id'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Poll maker running on ${PORT}`));
