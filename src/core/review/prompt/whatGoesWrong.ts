export const whatGoesWrong: readonly string[] = [
  "   - **Results:** a condition the wrong way round, a missing case, an empty or missing value, the first and last item, time zones, units, rounding.",
  "   - **Stopping halfway:** take each step that can fail. When it does, or when the process ends right there, what is already deleted, saved, sent or locked? Is the old copy gone before the new one is safe? Does someone see the error, or does it look like success? Does trying again do something twice?",
  "   - **Timing:** what can run at the same time here: two clicks, two requests, two jobs, two copies of the service? What can change between a check and the moment it is used? What happens when an answer or an event comes late, after the thing it is about was closed, replaced or deleted? Is every lock, listener and timer let go on every way out, an early return and an error included?",
  "   - **The same job elsewhere:** another path, screen or platform that does the same thing and now does it differently, or that needed this change too.",
  "   - **Code from outside:** what the library, the framework, the database or the other service really does with these values: its defaults, its limits, what it gives back when there is nothing, whether it throws, waits or changes its input. Read its source, its types or another use of it here. A function's name doesn't prove what it does.",
  "   - **Stored data:** old rows the new code can't read, a delete or update that reaches too far, a migration that runs while the old version is still live.",
  "   - **Access:** a missing permission check, one customer's data shown to another, a secret in a log or a page, input that reaches a query, a command, a path or HTML.",
  "   - **Contracts:** a field, a name, a default or an error that someone outside this change relies on.",
  "   - **Removed code:** what it protected against, and what does that now.",
  "   - **Load:** a query for each row, a list with no limit, a call that never times out.",
  "   - **Build and tests:** an install, a build, a type check or a test that this change breaks. Report it only when you can name the line that breaks and why.",
];
