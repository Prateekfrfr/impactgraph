import { Octokit } from "@octokit/rest";

const token = process.env.GITHUB_TOKEN;

if (!token) {
  throw new Error("GITHUB_TOKEN is not configured");
}

export const octokit = new Octokit({
  auth: token,
  userAgent: "ImpactGraph",
});

export function parseGitHubUrl(input: string) {
  let url: URL;

  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("Invalid URL");
  }

  if (
    url.hostname !== "github.com" &&
    url.hostname !== "www.github.com"
  ) {
    throw new Error("URL must be a GitHub repository URL");
  }

  const parts = url.pathname
    .split("/")
    .filter(Boolean)
    .map((part) => part.replace(/\.git$/, ""));

  if (parts.length !== 2) {
    throw new Error(
      "URL must look like https://github.com/owner/repository"
    );
  }

  const [owner, repo] = parts;

  return {
    owner,
    repo,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

export async function getGitHubRepository(
  owner: string,
  repo: string
) {
  const response = await octokit.rest.repos.get({
    owner,
    repo,
  });

  return response.data;
}

export async function getRepositoryTree(
  owner: string,
  repo: string,
  branch: string
) {
  const response = await octokit.rest.git.getTree({
    owner,
    repo,
    tree_sha: branch,
    recursive: "true",
  });

  return response.data.tree;
}

export async function getFileContent(
  owner: string,
  repo: string,
  path: string,
  ref: string
) {
  const response = await octokit.rest.repos.getContent({
    owner,
    repo,
    path,
    ref,
  });

  return response.data;
}

export async function getMergedPullRequests(
  owner: string,
  repo: string
) {
  const pullRequests = [];

  for (let page = 1; page <= 2; page++) {
    const response = await octokit.rest.pulls.list({
      owner,
      repo,
      state: "closed",
      sort: "updated",
      direction: "desc",
      per_page: 100,
      page,
    });

    const merged = response.data.filter(
      (pullRequest) => pullRequest.merged_at !== null
    );

    pullRequests.push(...merged);

    if (response.data.length < 100) {
      break;
    }
  }

  const mergedPullRequests = pullRequests.slice(0, 200);

  // The list endpoint does not reliably include changed_files. Fetch the
  // pull-request detail so historical documents retain the full PR shape.
  return Promise.all(
    mergedPullRequests.map(async (pullRequest) => {
      const response = await octokit.rest.pulls.get({
        owner,
        repo,
        pull_number: pullRequest.number,
      });

      return response.data;
    })
  );
}

export async function getOpenPullRequests(
  owner: string,
  repo: string
) {
  const response = await octokit.rest.pulls.list({
    owner,
    repo,
    state: "open",
    sort: "updated",
    direction: "desc",
    per_page: 100,
  });

  return response.data;
}

export async function getPullRequest(
  owner: string,
  repo: string,
  pullNumber: number
) {
  const response = await octokit.rest.pulls.get({
    owner,
    repo,
    pull_number: pullNumber,
  });

  return response.data;
}

export async function getIssues(
  owner: string,
  repo: string
) {
  const issues = [];

  for (let page = 1; page <= 2; page++) {
    const response = await octokit.rest.issues.listForRepo({
      owner,
      repo,
      state: "all",
      sort: "updated",
      direction: "desc",
      per_page: 100,
      page,
    });

    const actualIssues = response.data.filter(
      (issue) => !issue.pull_request
    );

    issues.push(...actualIssues);

    if (response.data.length < 100) {
      break;
    }
  }

  return issues.slice(0, 200);
}

export async function getPullRequestFiles(
  owner: string,
  repo: string,
  pullNumber: number
) {
  const files = [];

  for (let page = 1; page <= 3; page++) {
    const response = await octokit.rest.pulls.listFiles({
      owner,
      repo,
      pull_number: pullNumber,
      per_page: 100,
      page,
    });

    files.push(...response.data);
    if (response.data.length < 100) break;
  }

  return files;
}
