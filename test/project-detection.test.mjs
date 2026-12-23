import assert from 'node:assert/strict';
import { linkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { detectProject } from '../src/project-detection.mjs';

const repo = project => ({ project, basis:'repository' });
const folder = project => ({ project, basis:'folder' });
const fallback = { project:'Personal', basis:'fallback' };
const config = '[remote "origin"]\n url = git@github.com:Owner/Widgets.git\n';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'hecue-project-'));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  function mkdir(...parts) {
    const path = join(...parts);
    mkdirSync(path, { recursive:true });
    return path;
  }
  const home = mkdir(root, 'private-user');
  function git(dir, text = config) {
    const path = join(mkdir(dir, '.git'), 'config');
    writeFileSync(path, text);
    return path;
  }
  function detect(input) {
    return detectProject({ home, source:'codex', ...input });
  }
  function transcript(source, dir) {
    const name = dir.replace(/[^a-z0-9]/gi, '-');
    const child = source === 'cursor' ? [name.replace(/^-/, ''), 'agent-transcripts', 'chat'] : [name];
    // No transcript is created. Detection must use only the path hint.
    return join(realpathSync(home), '.' + source, 'projects', ...child, 'chat.jsonl');
  }
  return { root, home, mkdir, git, detect, transcript };
}

test('GitHub transports, case, URL credentials and clone names converge on owner/repo', () => {
  for (const remote of [
    'git@github.com:Owner/Widgets.git', 'ssh://git@GitHub.com:22/OWNER/Widgets',
    'https://user:ghp_abcd123@github.com/owner/widgets.GIT/?access_token=secret#private',
    'https://github.com/OWNER/WIDGETS', 'ssh://git@ssh.github.com:443/owner/widgets.git',
  ]) {
    assert.deepEqual(detectProject({ remote, cwd:'/a/clone' }), repo('owner/widgets'));
  }
  assert.deepEqual(detectProject({ remote:'https://github.com/other/widgets.git' }), repo('other/widgets'));
  for (const remote of ['git@code.example.org:Team/UI/Widgets.git', 'https://CODE.EXAMPLE.ORG/Team/UI/Widgets']) {
    assert.deepEqual(detectProject({ remote }), repo('code.example.org/Team/UI/Widgets'));
  }
  assert.deepEqual(detectProject({ remote:'git@forge:Team/Widgets.git' }), repo('forge/Team/Widgets'));
});

test('local paths, ambiguous URLs and sensitive names never become repository labels', () => {
  for (const remote of [
    'file:///home/private-user/thing.git', '/tmp/private-user/thing.git', 'C:/dev/thing.git',
    'git@host.example:/home/private-user/thing.git', 'git@host.example:/srv/private-user/thing.git',
    'https://github.com/owner/repo/tree/main',
    'https://github.com/../secret', 'https://github.com/owner/repo%2Fname', 'https://github.com/foo',
    'https://github.com/owner/ghp_0123456789abcdef', 'https://host.example/github_pat_123456789/test',
    'https://github.com/glpat-123456789/repo', 'https://github.com/owner/repo\nother',
    'https://github.com/owner/' + 'a-'.repeat(80), null, {}, [1],
  ]) assert.deepEqual(detectProject({ remote }), fallback);
});

test('SSH and SCP aliases use only an explicit local binding, including for a Git config origin', t => {
  const { home, mkdir, git, detect } = fixture(t);
  const remote = 'git@github.com.example.test:Owner/Widgets.git';
  const original = repo('github.com.example.test/Owner/Widgets');
  const cwd = mkdir(home, 'clone');
  git(cwd, '[remote "origin"]\n url = ' + remote);
  assert.deepEqual(detect({ remote }), original);
  assert.deepEqual(detect({ cwd }), original);
  const config = join(mkdir(home, '.ssh'), 'config');
  writeFileSync(config, [
    'Host other', '  HostName unrelated.private.example', '  User private-user',
    'Host GitHub.com.Example.Test', '  HostName GITHUB.COM # explicitly assigned',
    '  IdentityFile ~/.ssh/private-key', '  ProxyCommand echo private-data',
    'Host build mirror', '  HostName = "gitlab.com"', '  PasswordAuthentication no',
    'Host short short_name', '  HostName ssh.github.com', 'Host *', '  AddKeysToAgent yes',
  ].join('\r\n'));
  assert.deepEqual(detect({ remote }), repo('owner/widgets'));
  assert.deepEqual(detect({ cwd }), repo('owner/widgets'));
  assert.deepEqual(detect({ remote:'ssh://git@github.com.example.test:22/OWNER/Widgets.git' }), repo('owner/widgets'));
  assert.deepEqual(detect({ remote:'git@short:Owner/Widgets' }), repo('owner/widgets'));
  assert.deepEqual(detect({ remote:'short:Owner/Widgets' }), repo('owner/widgets'));
  assert.deepEqual(detect({ remote:'git@short_name:Owner/Widgets' }), repo('owner/widgets'));
  assert.deepEqual(detect({ remote:'git@build:Owner/Widgets' }), repo('gitlab.com/Owner/Widgets'));
  assert.deepEqual(detect({ remote:'git@mirror:Owner/Widgets' }), repo('gitlab.com/Owner/Widgets'));
  assert.deepEqual(detect({ remote:'https://github.com.example.test/Owner/Widgets.git' }), original);
  assert.deepEqual(detect({ remote:'git://github.com.example.test/Owner/Widgets.git' }), original);
  assert.deepEqual(detect({ remote:'git@other:Owner/Widgets' }), repo('other/Owner/Widgets'));
});

test('untrusted, ambiguous and indirect SSH settings cannot change or disclose host identities', t => {
  const { home, mkdir, detect } = fixture(t);
  const remote = 'git@github.com.example.test:Owner/Widgets.git';
  const config = join(mkdir(home, '.ssh'), 'config');
  const explicit = 'Host github.com.example.test\n HostName github.com\n';
  writeFileSync(join(home, '.ssh', 'other'), explicit);
  for (const text of [
    'Host github.com.example.test-alt\n HostName github.com',
    'Host github.com.*\n HostName github.com',
    'Host github.com.example.test\n HostName github.com.evil',
    'Host github.com.example.test\n HostName github.com#evil',
    'Host github.com.example.test\n HostName private.corp.example',
    'Host github.com.example.test\n HostName %h',
    'Host github.com.example.test\n HostName github.com/private',
    'Host github.com.example.test\n IdentityFile ~/.ssh/other',
    'Host github.com.example.test\n Match exec "ignored"\n HostName github.com',
    'Include ~/.ssh/other', 'Host *\n HostName gitlab.com\n' + explicit,
    explicit + ' HostName bitbucket.org', explicit + 'Host github.com.example.test\n HostName gitlab.com',
    explicit + '#'.repeat(65536), explicit + '\0',
  ]) {
    writeFileSync(config, text);
    assert.deepEqual(detect({ remote }), repo('github.com.example.test/Owner/Widgets'));
  }
});

test('SSH aliases cannot be imported through linked files or linked .ssh directories',
  { skip:process.platform === 'win32' }, t => {
    const { home, root, mkdir, detect } = fixture(t);
    const remote = 'git@github.com.example.test:Owner/Widgets.git';
    const outside = mkdir(root, 'outside');
    const config = join(outside, 'config');
    writeFileSync(config, 'Host github.com.example.test\n HostName github.com');
    symlinkSync(outside, join(home, '.ssh'));
    assert.deepEqual(detect({ remote }), repo('github.com.example.test/Owner/Widgets'));
    for (const link of [symlinkSync, linkSync]) {
      const home = mkdir(root, link.name);
      link(config, join(mkdir(home, '.ssh'), 'config'));
      assert.deepEqual(detect({ home, remote }), repo('github.com.example.test/Owner/Widgets'));
    }
  });

test('folder fallback uses only the last safe component, including foreign platform paths', () => {
  for (const cwd of ['C:\\Users\\private-user\\work\\My App\\', 'D:/Dev/My App', '/home/private-user/work/My App/']) {
    assert.deepEqual(detectProject({ cwd }), folder('My App'));
  }
  assert.deepEqual(detectProject({ cwd:'/Users/private-user/项目' }), folder('项目'));
  assert.deepEqual(detectProject({ cwd:'C:\\elsewhere\\private-user', home:'c:/elsewhere/private-user' }), fallback);
  for (const cwd of [
    '/', '/root', '/Users/private-user/', '/home/private-user', 'C:\\', 'C:\\Users\\private-user',
    '\\\\network\\private', 'relative', '/root/name/../secret', '/tmp/.ssh', '/tmp/ghp_0123456789abcdef',
    '/private/var/root', '/Users/person/.cursor/projects/Users-person-dev-myapp',
    '/tmp/token=secret', '/tmp/app?auth=123', '/tmp/abc\u202edef', '/tmp/unsafe\nname', null, 42,
  ]) assert.deepEqual(detectProject({ cwd }), fallback);
});

test('prefer the explicit remote, then the nearest literal local origin below home', t => {
  const { home, mkdir, git, detect } = fixture(t);
  git(home);
  assert.deepEqual(detect({ cwd:home }), fallback);
  const app = mkdir(home, 'unrelated-clone');
  assert.deepEqual(detect({ cwd:app }), folder('unrelated-clone'));
  const cwd = mkdir(app, 'src', 'ui');
  git(app, '[remote "upstream"]\n url = https://github.com/upstream/other\n' +
    '[remote "origin"]\r\n pushurl = https://github.com/push/other\r\n' +
    '  URL = "https://user:password@GitHub.com/Owner/Widgets.git?token=private" # local comment\r\n');
  assert.deepEqual(detect({ cwd }), repo('owner/widgets'));
  assert.deepEqual(detect({ cwd:realpathSync(cwd) }), repo('owner/widgets'));
  assert.deepEqual(detect({ cwd, remote:'git@github.com:user/fork.git' }), repo('user/fork'));
  git(cwd, '[remote "origin"]\n url = ssh://git@code.example.org:22/team/project.git');
  assert.deepEqual(detect({ cwd }), repo('code.example.org/team/project'));
});

test('worktrees, includes and oversized or missing configs stop the ancestor search', t => {
  const { home, mkdir, git, detect } = fixture(t);
  const app = mkdir(home, 'parent');
  const configPath = git(app);
  const cwd = mkdir(app, 'child');
  writeFileSync(join(cwd, '.git'), 'gitdir: ' + join(app, '.git'));
  assert.deepEqual(detect({ cwd }), folder('child'));
  const other = mkdir(app, 'other');
  mkdir(other, '.git');
  assert.deepEqual(detect({ cwd:other }), folder('other'));
  git(other, '[include]\n path = ' + configPath + '\n[remote "origin"]\n pushurl = git@github.com:user/private.git');
  assert.deepEqual(detect({ cwd:other }), folder('other'));
  git(other, config + '#'.repeat(65536));
  assert.deepEqual(detect({ cwd:other }), folder('other'));
});

test('deep workspaces stop before exceeding the Git or encoded search budgets', t => {
  const { home, mkdir, git, detect, transcript } = fixture(t);
  const app = mkdir(home, 'app');
  git(app);
  const cwd = mkdir(app, ...Array(25).fill('src'));
  assert.deepEqual(detect({ cwd }), folder('src'));
  assert.deepEqual(detect({ source:'cursor', path:transcript('cursor', cwd) }), fallback);
});

test('refuse Git lookup outside home, through links or through hardlinked config files',
  { skip:process.platform === 'win32' }, t => {
    const { home, root, mkdir, git, detect } = fixture(t);
    const outside = mkdir(root, 'private-user-other');
    const configPath = git(outside);
    const alias = join(home, 'alias');
    symlinkSync(outside, alias);
    assert.deepEqual(detect({ cwd:outside }), folder('private-user-other'));
    assert.deepEqual(detect({ cwd:alias }), folder('alias'));
    mkdir(outside, 'sub');
    assert.deepEqual(detect({ cwd:join(alias, 'sub') }), folder('sub'));
    const gitLink = mkdir(home, 'git-link');
    symlinkSync(join(outside, '.git'), join(gitLink, '.git'));
    assert.deepEqual(detect({ cwd:gitLink }), folder('git-link'));
    for (const link of [symlinkSync, linkSync]) {
      const cwd = mkdir(home, link.name);
      link(configPath, join(mkdir(cwd, '.git'), 'config'));
      assert.deepEqual(detect({ cwd }), folder(link.name));
    }
  });

for (const source of ['claude', 'cursor']) {
  test(source + ' resolves a unique local encoded folder and falls back on ambiguity or missing paths', t => {
    const { home, mkdir, git, detect, transcript } = fixture(t);
    const cwd = join(home, 'work', 'my-app');
    const path = transcript(source, cwd);
    assert.deepEqual(detect({ source, path }), fallback);
    mkdir(cwd);
    assert.deepEqual(detect({ source, path }), folder('my-app'));
    git(cwd);
    assert.deepEqual(detect({ source, path }), repo('owner/widgets'));
    const other = mkdir(home, 'work-my', 'app');
    assert.deepEqual(detect({ source, path }), fallback);
    assert.deepEqual(detect({ source, path, cwd:other }), folder('app'));
    assert.deepEqual(detect({ source, path:transcript(source, mkdir(home, 'A folder.v2')) }), folder('A folder.v2'));
    assert.deepEqual(detect({ source:'codex', path }), fallback);
    assert.deepEqual(detect({ source, path:join(home, 'elsewhere', 'chat.jsonl') }), fallback);
  });
}
