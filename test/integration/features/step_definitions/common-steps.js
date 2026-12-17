import {mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {visibilityOptions} from '@form8ion/core';
import {promptConstants as githubPromptConstants} from '@form8ion/github';

import {After, Before, setWorldConstructor, When} from '@cucumber/cucumber';
import any from '@travi/any';
import * as td from 'testdouble';

import {World} from '../support/world.js';
import {githubToken} from './vcs/github-api-steps.js';

setWorldConstructor(World);

Before(async function () {
  this.originalDirectory = process.cwd();
  this.originalHome = process.env.HOME;
  this.originalUserProfile = process.env.USERPROFILE;
  this.temporaryDirectory = mkdtempSync(join(realpathSync(tmpdir()), 'travi-cli-integration-'));
  this.projectRoot = join(this.temporaryDirectory, 'project');
  process.env.HOME = join(this.temporaryDirectory, 'home');
  process.env.USERPROFILE = process.env.HOME;
  mkdirSync(this.projectRoot);
  mkdirSync(process.env.HOME);
  process.chdir(this.projectRoot);
  this.githubUser = any.word();
  this.projectName = any.word();
  this.visibility = any.fromList(Object.keys(visibilityOptions));
  this.shouldBeScoped = any.boolean();
  this.scope = this.shouldBeScoped || ['ISS', 'CS'].includes(this.visibility) ? any.word() : undefined;
  this.projectDescription = any.sentence();
  writeFileSync(join(process.env.HOME, '.netrc'), `machine api.github.com\n  login ${githubToken}`);
  writeFileSync(join(process.env.HOME, '.gitconfig'), `[github]\n\tuser = ${this.githubUser}`);

  ({execa: this.execa} = (await td.replaceEsm('execa')));
  this.git = await td.replaceEsm('simple-git');
});

After(function () {
  td.reset();
  process.chdir(this.originalDirectory);
  if (undefined === this.originalHome) delete process.env.HOME;
  else process.env.HOME = this.originalHome;
  if (undefined === this.originalUserProfile) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = this.originalUserProfile;
  rmSync(this.temporaryDirectory, {recursive: true, force: true});
});

When(/^the project is scaffolded$/, async function () {
  const {promptConstants: projectPromptConstants} = await import('@form8ion/project');
  const {promptConstants: javascriptPromptConstants} = await import('@form8ion/javascript');
  const {projectTypes} = await import('@form8ion/javascript-core');
  const projectQuestionNames = {
    ...projectPromptConstants.questionNames[projectPromptConstants.ids.BASE_DETAILS],
    ...projectPromptConstants.questionNames[projectPromptConstants.ids.GIT_REPOSITORY],
    ...projectPromptConstants.questionNames[projectPromptConstants.ids.REPOSITORY_HOST],
    ...projectPromptConstants.questionNames[projectPromptConstants.ids.PROJECT_LANGUAGE],
    ...projectPromptConstants.questionNames[projectPromptConstants.ids.DEPENDENCY_UPDATER],
    ...projectPromptConstants.questionNames[projectPromptConstants.ids.COVERAGE_SERVICE]
  };
  const {
    JAVASCRIPT_BASE_DETAILS: javascriptBaseDetailsQuestionNames,
    PROJECT_TYPE_PLUGIN: javascriptProjectTypePluginQuestionNames,
    PACKAGE_BUNDLER: javascriptPackageBundlerQuestionNames,
    UNIT_TESTING: javascriptUnitTestingQuestionNames,
    INTEGRATION_TESTING: javascriptIntegrationTestingQuestionNames
  } = javascriptPromptConstants.questionNames;
  const repoShouldBeCreated = this.getAnswerFor(projectQuestionNames.GIT_REPO);
  const projectLanguage = this.getAnswerFor(projectQuestionNames.PROJECT_LANGUAGE);
  const jsProjectType = this.getAnswerFor(javascriptBaseDetailsQuestionNames.PROJECT_TYPE) || projectTypes.PACKAGE;

  const {default: scaffoldProject} = (await import('../../../../src/scaffolder/action.js'));

  await scaffoldProject({
    [projectQuestionNames.PROJECT_NAME]: this.projectName,
    [projectQuestionNames.DESCRIPTION]: this.projectDescription,
    [projectQuestionNames.VISIBILITY]: this.visibility,
    [projectQuestionNames.DEPENDENCY_UPDATER]: any.word(),
    [projectQuestionNames.COVERAGE_SERVICE]: 'Codecov',
    ...'OSS' === this.visibility && {
      [projectQuestionNames.LICENSE]: 'MIT',
      [projectQuestionNames.COPYRIGHT_HOLDER]: 'Matt Travi',
      [projectQuestionNames.COPYRIGHT_YEAR]: 2000
    },
    ...['ISS', 'CS'].includes(this.visibility) && {[projectQuestionNames.UNLICENSED]: true},
    [projectQuestionNames.GIT_REPO]: repoShouldBeCreated,
    ...repoShouldBeCreated && {
      [projectQuestionNames.REPO_HOST]: 'GitHub',
      [githubPromptConstants.questionNames[githubPromptConstants.ids.GITHUB_DETAILS].ACCOUNT_TYPE]: 'user',
      [githubPromptConstants.questionNames[githubPromptConstants.ids.REQUIRED_CHECK_BYPASS].ADMIN_BYPASS]: true
    },
    [projectQuestionNames.PROJECT_LANGUAGE]: projectLanguage,
    ...'JavaScript' === projectLanguage && {
      [javascriptBaseDetailsQuestionNames.NODE_VERSION_CATEGORY]: 'LTS',
      [javascriptBaseDetailsQuestionNames.AUTHOR_NAME]: any.word(),
      [javascriptBaseDetailsQuestionNames.AUTHOR_EMAIL]: any.email(),
      [javascriptBaseDetailsQuestionNames.AUTHOR_URL]: any.url(),
      [javascriptBaseDetailsQuestionNames.PROJECT_TYPE]: jsProjectType,
      ...projectTypes.APPLICATION === jsProjectType && {
        [javascriptBaseDetailsQuestionNames.HOST]: 'Other'
      },
      ...projectTypes.PACKAGE === jsProjectType && {
        [javascriptPackageBundlerQuestionNames.PACKAGE_BUNDLER]:
          this.getAnswerFor(javascriptPackageBundlerQuestionNames.PACKAGE_BUNDLER),
        [javascriptBaseDetailsQuestionNames.PROVIDE_EXAMPLE]: true
      },
      [javascriptBaseDetailsQuestionNames.UNIT_TESTS]: true,
      [javascriptBaseDetailsQuestionNames.INTEGRATION_TESTS]: true,
      [javascriptIntegrationTestingQuestionNames.INTEGRATION_TEST_FRAMEWORK]: 'cucumber',
      [javascriptBaseDetailsQuestionNames.CONFIGURE_LINTING]: true,
      [javascriptProjectTypePluginQuestionNames.PROJECT_TYPE_CHOICE]:
        this.getAnswerFor(javascriptProjectTypePluginQuestionNames.PROJECT_TYPE_CHOICE) || 'Other',
      [javascriptBaseDetailsQuestionNames.SHOULD_BE_SCOPED]: this.shouldBeScoped,
      [javascriptBaseDetailsQuestionNames.SCOPE]: this.scope,
      [javascriptUnitTestingQuestionNames.UNIT_TEST_FRAMEWORK]: 'mocha',
      [javascriptBaseDetailsQuestionNames.DIALECT]: this.dialect
    }
  })();
});

When('a package is added to the monorepo', async function () {
  const {promptConstants: addPackagePromptConstants} = await import('@form8ion/add-package-to-monorepo');
  const {promptConstants: javascriptPromptConstants} = await import('@form8ion/javascript');
  const {PACKAGE_DETAILS: addPackageQuestionNames} = addPackagePromptConstants.questionNames;
  const {
    JAVASCRIPT_BASE_DETAILS: javascriptBaseDetailsQuestionNames,
    PROJECT_TYPE_PLUGIN: javascriptProjectTypePluginQuestionNames,
    PACKAGE_BUNDLER: javascriptPackageBundlerQuestionNames,
    UNIT_TESTING: javascriptUnitTestingQuestionNames,
    INTEGRATION_TESTING: javascriptIntegrationTestingQuestionNames
  } = javascriptPromptConstants.questionNames;

  const {default: addPackageToMonorepo} = await import('../../../../src/add-package/action.js');

  if ('lerna' === this.monorepoType) {
    writeFileSync('lerna.json', JSON.stringify({packages: ['packages/*']}));
    writeFileSync('package.json', JSON.stringify({repository: `${this.githubUser}/${this.projectName}`}));
    writeFileSync('package-lock.json', JSON.stringify(any.simpleObject()));
  }
  writeFileSync(join(process.env.HOME, '.netrc'), `machine github.com\n  login ${githubToken}`);

  await addPackageToMonorepo({
    [addPackageQuestionNames.PROJECT_NAME]: this.projectName,
    [addPackageQuestionNames.DESCRIPTION]: this.projectDescription,
    [addPackageQuestionNames.VISIBILITY]: this.visibility,
    [javascriptBaseDetailsQuestionNames.PROVIDE_EXAMPLE]: true,
    ...'OSS' === this.visibility && {
      [addPackageQuestionNames.LICENSE]: 'MIT',
      [addPackageQuestionNames.COPYRIGHT_HOLDER]: any.word(),
      [addPackageQuestionNames.COPYRIGHT_YEAR]: 2000
    },
    ...['ISS', 'CS'].includes(this.visibility) && {[addPackageQuestionNames.UNLICENSED]: true},
    [javascriptBaseDetailsQuestionNames.UNIT_TESTS]: true,
    [javascriptBaseDetailsQuestionNames.INTEGRATION_TESTS]: true,
    [javascriptIntegrationTestingQuestionNames.INTEGRATION_TEST_FRAMEWORK]: 'cucumber',
    [javascriptBaseDetailsQuestionNames.CONFIGURE_LINTING]: true,
    [javascriptBaseDetailsQuestionNames.SHOULD_BE_SCOPED]: this.shouldBeScoped,
    [javascriptBaseDetailsQuestionNames.SCOPE]: this.scope,
    [javascriptBaseDetailsQuestionNames.AUTHOR_NAME]: any.word(),
    [javascriptBaseDetailsQuestionNames.AUTHOR_EMAIL]: any.email(),
    [javascriptBaseDetailsQuestionNames.AUTHOR_URL]: any.url(),
    [javascriptProjectTypePluginQuestionNames.PROJECT_TYPE_CHOICE]: 'Other',
    [javascriptUnitTestingQuestionNames.UNIT_TEST_FRAMEWORK]: 'mocha',
    [javascriptPackageBundlerQuestionNames.PACKAGE_BUNDLER]: 'Rollup',
    [javascriptBaseDetailsQuestionNames.DIALECT]: this.dialect
  });
});

When('the project is lifted', async function () {
  const {questionNames: liftQuestionNames} = await import('@form8ion/lift');

  writeFileSync('README.md', `# project-name

<!--status-badges start -->
<!--status-badges end -->

<!--consumer-badges start -->
<!--consumer-badges end -->

<!--contribution-badges start -->
<!--contribution-badges end -->
`);

  const {default: liftProject} = (await import('../../../../src/lift/action.js'));

  await liftProject({decisions: {[liftQuestionNames.SCAFFOLDER]: 'Codecov'}});
});
