# GREEN step

Write the production code that turns the step's tests green, or that satisfies the step's closure criterion.

1. Read the step's tests and what the brief names: the plan references, or the findings and the code they point at. Replace the bodies of the stubs the plan RED left at the brief's paths. When the brief names `SAI_LEARNINGS.md`, Fetch? `@sai/policies/sai-learnings-consumption.md` and follow it in the code you write.
2. Write the minimal production code that satisfies the tests and the spec scenarios they name. Follow the project's conventions and the glossary terms where they exist: consult `docs/glossary/0000-INDEX.md` first and open only the context files it matches, or the old root `GLOSSARY.md` when no index exists.
3. Run the step's tests as your card's § Done says and iterate on production files until they pass. The coordinator also runs the tests related to the files you changed, so a test that breaks next to your change is yours to fix when it is a production defect.

A step with a closure criterion has no tests: write what the brief lists, and check the criterion by running the command or reading the file it names.
