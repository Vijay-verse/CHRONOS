import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    if (
      ["./ledger-base", "./album-ledger", "./model"].includes(specifier) &&
      /\/(album-ledger|ledger|ledger-base)\.ts$/.test(context.parentURL)
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
