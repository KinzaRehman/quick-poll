const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PEOPLE = ['dagi', 'su', 'chanely', 'thay', 'lucious', 'maya', 'cam', 'kinza'];

// votes: { voterName: choiceName } — one vote per person, in memory.
const votes = {};

app.get('/api/people', (req, res) => {
  res.json({ people: PEOPLE });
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
  const changed = Boolean(votes[voter]);
  votes[voter] = choice;
  res.json({ ok: true, changed });
});

app.post('/api/unvote', (req, res) => {
  const voter = String(req.body.voter || '').toLowerCase();
  if (!PEOPLE.includes(voter)) {
    return res.status(400).json({ error: 'Unknown person.' });
  }
  delete votes[voter];
  res.json({ ok: true });
});

app.get('/api/results', (req, res) => {
  const tally = {};
  for (const p of PEOPLE) tally[p] = 0;
  for (const choice of Object.values(votes)) tally[choice] += 1;

  res.json({
    tally,
    voted: Object.keys(votes),
    totalVotes: Object.keys(votes).length,
    totalPeople: PEOPLE.length,
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Quick poll running on ${PORT}`));
