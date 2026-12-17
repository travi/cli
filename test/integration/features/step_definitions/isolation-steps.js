import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';

import {Then} from '@cucumber/cucumber';
import {assert} from 'chai';

import {githubToken} from './vcs/github-api-steps.js';

let previousTemporaryDirectory;

Then('the scenario has an isolated project and home', function () {
  if (previousTemporaryDirectory) assert.isFalse(existsSync(previousTemporaryDirectory));
  assert.notEqual(this.projectRoot, this.originalDirectory);
  assert.notEqual(process.env.HOME, this.originalHome);
  assert.equal(process.cwd(), this.projectRoot);
  assert.equal(homedir(), process.env.HOME);
  assert.equal(
    readFileSync(join(process.env.HOME, '.netrc'), 'utf8'),
    `machine api.github.com\n  login ${githubToken}`
  );
  assert.equal(readFileSync(join(process.env.HOME, '.gitconfig'), 'utf8'), `[github]\n\tuser = ${this.githubUser}`);
  assert.isFalse(existsSync(join(this.projectRoot, 'sentinel')));
  assert.isFalse(existsSync(join(process.env.HOME, 'sentinel')));
  writeFileSync(join(this.projectRoot, 'sentinel'), 'project');
  writeFileSync(join(process.env.HOME, 'sentinel'), 'home');
  previousTemporaryDirectory = this.temporaryDirectory;
});
