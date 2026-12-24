import {
  type ReviewApp,
  reviewAppIds,
  reviewAppNames,
  reviewCheckName,
} from "~/core/review/names.js";

const administrators = {
  actor_id: 5,
  actor_type: "RepositoryRole",
  bypass_mode: "pull_request",
};

export function renderRequiredCheck(app: ReviewApp | undefined): string {
  const check = {
    context: reviewCheckName,
    ...(app === undefined ? {} : { integration_id: reviewAppIds[app] }),
  };
  return JSON.stringify({
    bypass_actors: [administrators],
    conditions: { ref_name: { exclude: [], include: ["~DEFAULT_BRANCH"] } },
    enforcement: "active",
    name:
      app === undefined
        ? reviewCheckName
        : `${reviewCheckName} by the ${reviewAppNames[app]} app`,
    rules: [
      {
        parameters: {
          do_not_enforce_on_create: true,
          required_status_checks: [check],
          strict_required_status_checks_policy: false,
        },
        type: "required_status_checks",
      },
    ],
    target: "branch",
  });
}
