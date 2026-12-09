import { dirname, resolve } from "node:path";
import ts from "typescript";
import { type ProbeResult, probeRun } from "../../probes/run.ts";

const FACTORY = "packages/icons/src/factory-core.ts";
const TYPECHECK = "packages/icons/src/native/outline-contract.typecheck.ts";
const OVERLOAD =
	/source:\s*ExpandedOutlineIconSource,\s*\): IconComponent<ExpandedOutlineIconProps, TElement>;/;

export function mutateNativeOutlineTypes(): boolean {
	const root = process.cwd();
	const configPath = resolve(root, "packages/icons/tsconfig.json");
	const config = ts.readConfigFile(configPath, ts.sys.readFile);
	if (config.error) return false;
	const parsed = ts.parseJsonConfigFileContent(
		config.config,
		ts.sys,
		dirname(configPath),
	);
	const factoryPath = resolve(root, FACTORY);
	const typecheckPath = resolve(root, TYPECHECK);
	const source = ts.sys.readFile(factoryPath);
	if (
		source === undefined ||
		!OVERLOAD.test(source) ||
		!parsed.fileNames.some((file) => resolve(file) === typecheckPath)
	)
		return false;
	const mutated = source.replace(
		OVERLOAD,
		"source: ExpandedOutlineIconSource,\n\t): IconComponent<OutlineIconProps, TElement>;",
	);
	const options = { ...parsed.options, noEmit: true };
	const host = ts.createCompilerHost(options);
	const readFile = host.readFile.bind(host);
	const getSourceFile = host.getSourceFile.bind(host);
	host.readFile = (file) =>
		resolve(file) === factoryPath ? mutated : readFile(file);
	host.getSourceFile = (file, languageVersion, onError, shouldCreateNew) =>
		resolve(file) === factoryPath
			? ts.createSourceFile(file, mutated, languageVersion, true)
			: getSourceFile(file, languageVersion, onError, shouldCreateNew);
	const program = ts.createProgram({
		rootNames: parsed.fileNames,
		options,
		host,
	});
	return ts
		.getPreEmitDiagnostics(program)
		.some(
			(diagnostic) =>
				diagnostic.code === 2322 &&
				diagnostic.file !== undefined &&
				resolve(diagnostic.file.fileName) === typecheckPath &&
				ts
					.flattenDiagnosticMessageText(diagnostic.messageText, "\n")
					.includes("not assignable"),
		);
}

export function probeOutlineTypes(): ProbeResult {
	const run = probeRun("tipos Outline nativo");
	run.check(
		mutateNativeOutlineTypes(),
		"el typecheck detecta strokeWidth en línea expandida",
	);
	return run.result();
}
