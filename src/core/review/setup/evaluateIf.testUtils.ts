type Context = Record<string, unknown>;

const token =
  /'[^']*'|&&|\|\||==|!=|[!(),]|[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*/g;

const toText = (value: unknown) => (typeof value === "string" ? value : "");
const functions: Record<string, (...given: unknown[]) => boolean> = {
  cancelled: () => false,
  contains: (text, part) => toText(text).includes(toText(part)),
  startsWith: (text, start) => toText(text).startsWith(toText(start)),
};

/** Evaluates a job's `if` as GitHub does: a property that isn't there is null, not an error. */
export function evaluateIf(condition: string, context: Context): boolean {
  const tokens = condition.match(token) ?? [];
  let at = 0;
  const take = (wanted: string) => {
    if (tokens[at] !== wanted) return false;
    at += 1;
    return true;
  };
  const read = (path: string) =>
    path
      .split(".")
      .reduce<unknown>(
        (value, key) => (value as Context | undefined)?.[key],
        context,
      );

  function value(): unknown {
    if (take("!")) return !value();
    if (take("(")) {
      const inside = either();
      if (!take(")")) throw new Error(`No ) at token ${at}.`);
      return inside;
    }
    const word = tokens[at] ?? "";
    at += 1;
    if (word.startsWith("'")) return word.slice(1, -1);
    if (!take("(")) return read(word);
    const given: unknown[] = [];
    while (!take(")")) {
      given.push(either());
      take(",");
    }
    const call = functions[word];
    if (call === undefined) throw new Error(`Unknown function ${word}.`);
    return call(...given);
  }

  function compared(): unknown {
    const left = value();
    if (take("==")) return left === value();
    return take("!=") ? left !== value() : left;
  }

  // Both sides are always read, so the position moves past them.
  function both(): unknown {
    let result = compared();
    while (take("&&")) {
      const right = compared();
      result = result ? right : result;
    }
    return result;
  }

  function either(): unknown {
    let result = both();
    while (take("||")) {
      const right = both();
      result = result ? result : right;
    }
    return result;
  }

  const result = Boolean(either());
  if (at < tokens.length)
    throw new Error(`Left over: ${tokens.slice(at).join(" ")}`);
  return result;
}
