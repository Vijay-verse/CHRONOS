import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    if (
      ["./ledger-base", "./album-ledger"].includes(specifier) &&
      context.parentURL?.endsWith("ledger.ts")
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
