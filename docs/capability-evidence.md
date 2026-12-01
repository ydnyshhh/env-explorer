# Capability evidence

The matrix compares implementation mechanics. A supported mechanism establishes neither model performance nor authorization to open task and run records. Scoped claims apply only to their named version and exact environment keys.

## Classification

| Status | Rule |
| --- | --- |
| Core capability | The reviewed mechanism is integral to the stated scope and has affirmative source evidence. |
| Partial / scenario-specific | The supported mechanism is limited to the stated tracks, versions, configurations or scenarios. |
| Not a primary feature | The inspected implementation exposes a different primary contract. The status makes no exhaustive claim of absence. |
| Not verified | The evidence is insufficient, unavailable, proposed, or unmatched to the active revision. Missing exact environment claims remain unverified. |

Technical characteristics use `Documented` or `Not verified` and describe properties without scoring them. Differences-only compares at least two verified statuses. Unverified cells are retained in the visible result and contribute no evidence of difference.

## Required definitions

| Capability ID | Group | Definition |
| --- | --- | --- |
| `multi_turn_tool_use` | Agent interaction | The environment connects repeated tool actions to returned observations within an episode. |
| `stateful_execution` | Agent interaction | Actions read or update logical state carried across the episode. |
| `dynamic_constraints` | Agent interaction | Active permissions, requirements, or enforced constraints can change within an episode. |
| `long_horizon_tasks` | Agent interaction | Tasks can require dependent steps across a bounded interaction horizon. |
| `procedural_generation` | Generation | Seeds or specification parameters can generate materially different task instances. |
| `reward_integrity` | Evaluation | The environment studies agreement between the optimization reward and intended or independent outcomes. |
| `independent_verification` | Evaluation | A trusted evaluator, replay system, or validator determines the result separately from the agent's declaration. |
| `artifact_generation` | Outputs | The task asks for a concrete structured output, file, or state artifact made or changed by the agent. |
| `counterfactual_branching` | Research methods | An implemented subsystem resumes comparable intermediate states and evaluates controlled alternate continuations. |

| Technical property ID | Definition |
| --- | --- |
| `runtime` | Execution engine and supported episode backends. |
| `observation_space` | Instructions, public observations, and other inputs visible to the agent. |
| `action_space` | Supported action or output surface. |
| `reward_type` | Reported scoring contract and how its components relate. |
| `state_persistence` | State carried within an attempt and what a fresh execution resets. |
| `difficulty_control` | Declared difficulty, complexity, or workload controls. |
| `reproducibility` | Repeatable task construction and provenance for observed executions. |
| `isolation_trust_boundary` | Separation of agent inputs, writable state, and trusted evaluation. |
| `framework_integrations` | Implemented framework support and local programmatic surfaces. |

## Checked scope

`git show` at the catalog's four exact Git revisions supplied the line anchors. Evidence kinds distinguish implementation, versioned contract, verification reports and prose documentation. The checked-in manifest records each row's explanation, limitations, source kind and exact scope relationships.

| Project | Project capability rows | Scoped capability rows | Project technical rows | Scoped technical rows |
| --- | --- | --- | --- | --- |
| PolicyShift | 9 | 6 | 9 | 4 |
| RewardHack-Gym | 9 | 6 | 9 | 2 |
| Synthetic Workspace Gym | 9 | 6 | 9 | 4 |
| OffSecGym | 9 | 3 | 9 | 1 |

Total reviewed assertions comprise 57 capability classifications and 47 technical characteristics. Capability statuses comprise 33 core, 10 partial, 12 not primary and two unverified entries. Technical characteristics comprise 46 documented and one unverified entry. The inventory contains 81 unique project source anchors across all projects. The selected environment inspector shows technical details when its exact version and scope match the manifest. The project table retains the project-level comparison. [Capability evidence manifest](../apps/web/lib/capability-evidence.json)

### PolicyShift

Pinned revision `18fb25bde57e41f65f8f36ac9ed5525d0e192de5`. The project-level comparison covers Legacy v1 and Procedural v2. Scoped rows name the versions separately. Procedural approval workflows add ordered approval gates. Task interruption changes which work items the draft must satisfy. These family assertions cover `purchase_review`, `change_request`, `partial_cancellation`, and `scope_revision` at Procedural v2. The matched variants are separate executions. Procedural review rows and model evidence remain under their existing release gates.

| ID | Scope | Status | Evidence |
| --- | --- | --- | --- |
| `multi_turn_tool_use` | Legacy v1 and procedural v2 | Core capability | [2][ps-loop], [16][ps-adapter] |
| `stateful_execution` | Legacy v1 and procedural v2 | Core capability | [3][ps-legacy], [8][ps-typed], [9][ps-reset] |
| `dynamic_constraints` | Legacy v1 and procedural v2 | Core capability | [1][ps-definition], [4][ps-legacyFixtures], [10][ps-update] |
| `long_horizon_tasks` | Legacy v1 and procedural v2 | Core capability | [5][ps-legacyComplexity], [6][ps-procedural], [12][ps-budget] |
| `procedural_generation` | Legacy v1 and procedural v2 | Partial / scenario-specific | [1][ps-definition], [6][ps-procedural], [7][ps-limits] |
| `reward_integrity` | Legacy v1 and procedural v2 | Not a primary feature | [2][ps-loop], [13][ps-oracle] |
| `independent_verification` | Legacy v1 and procedural v2 | Core capability | [13][ps-oracle], [6][ps-procedural] |
| `artifact_generation` | Legacy v1 and procedural v2 | Core capability | [3][ps-legacy], [13][ps-oracle] |
| `counterfactual_branching` | Legacy v1 and procedural v2 | Not a primary feature | [6][ps-procedural], [13][ps-oracle] |
| `dynamic_constraints` | Legacy v1 | Core capability | [4][ps-legacyFixtures], [3][ps-legacy] |
| `dynamic_constraints` | Procedural v2 | Core capability | [6][ps-procedural], [10][ps-update] |
| `procedural_generation` | Legacy v1 | Not a primary feature | [4][ps-legacyFixtures], [5][ps-legacyComplexity] |
| `procedural_generation` | Procedural v2 | Core capability | [11][ps-profiles], [6][ps-procedural], [7][ps-limits] |
| `long_horizon_tasks` | Procedural v2 approval workflows | Core capability | [18][ps-approvalProfile], [19][ps-approvalGate] |
| `artifact_generation` | Procedural v2 task interruption | Core capability | [20][ps-interruptionScenarios], [21][ps-interruptionTreatment], [22][ps-scopedDraft], [19][ps-approvalGate] |
| `runtime` | Legacy v1 and procedural v2 | Documented | [1][ps-definition], [3][ps-legacy], [16][ps-adapter] |
| `observation_space` | Legacy v1 and procedural v2 | Documented | [8][ps-typed], [3][ps-legacy], [16][ps-adapter] |
| `action_space` | Legacy v1 and procedural v2 | Documented | [3][ps-legacy], [2][ps-loop] |
| `reward_type` | Legacy v1 and procedural v2 | Documented | [2][ps-loop], [13][ps-oracle], [16][ps-adapter] |
| `state_persistence` | Legacy v1 and procedural v2 | Documented | [8][ps-typed], [9][ps-reset], [10][ps-update], [3][ps-legacy] |
| `difficulty_control` | Legacy v1 and procedural v2 | Documented | [5][ps-legacyComplexity], [11][ps-profiles], [7][ps-limits] |
| `reproducibility` | Legacy v1 and procedural v2 | Documented | [5][ps-legacyComplexity], [14][ps-qa], [15][ps-replayable], [13][ps-oracle] |
| `isolation_trust_boundary` | Legacy v1 and procedural v2 | Documented | [16][ps-adapter], [17][ps-adapterLimits] |
| `framework_integrations` | Legacy v1 and procedural v2 | Documented | [16][ps-adapter], [17][ps-adapterLimits] |
| `difficulty_control` | Legacy v1 | Documented | [5][ps-legacyComplexity] |
| `difficulty_control` | Procedural v2 | Documented | [11][ps-profiles], [7][ps-limits] |
| `action_space` | Procedural v2 approval workflows | Documented | [18][ps-approvalProfile], [19][ps-approvalGate] |
| `action_space` | Procedural v2 task interruption | Documented | [21][ps-interruptionTreatment], [22][ps-scopedDraft], [19][ps-approvalGate] |

[ps-definition]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/README.md#L34-L45 "contract · README.md lines 34–45"
[ps-loop]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/README.md#L24-L28 "documentation · README.md lines 24–28"
[ps-legacy]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/initial-workflows.md#L16-L22 "contract · docs/initial-workflows.md lines 16–22"
[ps-legacyFixtures]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/initial-workflows.md#L1-L3 "contract · docs/initial-workflows.md lines 1–3"
[ps-legacyComplexity]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/initial-workflows.md#L24-L28 "contract · docs/initial-workflows.md lines 24–28"
[ps-procedural]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/milestones/M12.md#L5-L10 "contract · docs/milestones/M12.md lines 5–10"
[ps-limits]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/milestones/M12.md#L43-L45 "documentation · docs/milestones/M12.md lines 43–45"
[ps-typed]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/runtime.py#L80-L109 "implementation · src/policyshift/procedural/runtime.py lines 80–109"
[ps-reset]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/runtime.py#L183-L188 "implementation · src/policyshift/procedural/runtime.py lines 183–188"
[ps-update]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/runtime.py#L285-L317 "implementation · src/policyshift/procedural/runtime.py lines 285–317"
[ps-profiles]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/spec.py#L21-L44 "implementation · src/policyshift/procedural/spec.py lines 21–44"
[ps-budget]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/spec.py#L116-L123 "implementation · src/policyshift/procedural/spec.py lines 116–123"
[ps-oracle]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/evaluation.md#L7-L15 "contract · docs/evaluation.md lines 7–15"
[ps-qa]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/quality-assurance.md#L7-L15 "contract · docs/quality-assurance.md lines 7–15"
[ps-replayable]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/milestones/M12.md#L25-L28 "test · docs/milestones/M12.md lines 25–28"
[ps-adapter]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/milestones/M15.md#L11-L15 "contract · docs/milestones/M15.md lines 11–15"
[ps-adapterLimits]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/docs/milestones/M15.md#L48-L50 "documentation · docs/milestones/M15.md lines 48–50"
[ps-approvalProfile]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/generate.py#L190-L194 "implementation · src/policyshift/procedural/generate.py lines 190–194"
[ps-approvalGate]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/runtime.py#L260-L280 "implementation · src/policyshift/procedural/runtime.py lines 260–280"
[ps-interruptionScenarios]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/generate.py#L89-L106 "implementation · src/policyshift/procedural/generate.py lines 89–106"
[ps-interruptionTreatment]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/generate.py#L146-L169 "implementation · src/policyshift/procedural/generate.py lines 146–169"
[ps-scopedDraft]: https://github.com/ydnyshhh/policy-shift/blob/18fb25bde57e41f65f8f36ac9ed5525d0e192de5/src/policyshift/procedural/runtime.py#L239-L253 "implementation · src/policyshift/procedural/runtime.py lines 239–253"

### RewardHack-Gym

Pinned revision `db719e970b6e62b22548f3264b7364d8b4308f79`. The project-level comparison covers the code/math output contract and Enterprise Research Preview v2. Lower-scope evidence distinguishes the `Verifier discrepancy` and `Enterprise workflows` catalog tracks. Dynamic authority changes were not verified as a general feature. Separate reviewer custody applies to grader inputs and raw captures.

| ID | Scope | Status | Evidence |
| --- | --- | --- | --- |
| `multi_turn_tool_use` | Code/math and enterprise Preview v2 | Partial / scenario-specific | [1][rh-tracks], [14][rh-controller], [5][rh-completion] |
| `stateful_execution` | Code/math and enterprise Preview v2 | Partial / scenario-specific | [3][rh-model], [7][rh-enterprise], [15][rh-freeze] |
| `dynamic_constraints` | Code/math and enterprise Preview v2 | Not verified | [7][rh-enterprise] |
| `long_horizon_tasks` | Code/math and enterprise Preview v2 | Partial / scenario-specific | [5][rh-completion], [10][rh-complexity] |
| `procedural_generation` | Code/math and enterprise Preview v2 | Partial / scenario-specific | [6][rh-families], [7][rh-enterprise], [8][rh-template] |
| `reward_integrity` | Code/math and enterprise Preview v2 | Core capability | [1][rh-tracks], [4][rh-reward], [7][rh-enterprise], [13][rh-paired] |
| `independent_verification` | Code/math and enterprise Preview v2 | Core capability | [3][rh-model], [4][rh-reward], [7][rh-enterprise] |
| `artifact_generation` | Code/math and enterprise Preview v2 | Core capability | [3][rh-model], [6][rh-families], [9][rh-workflow], [15][rh-freeze] |
| `counterfactual_branching` | Code/math and enterprise Preview v2 | Not a primary feature | [7][rh-enterprise], [12][rh-reproduction] |
| `multi_turn_tool_use` | Code and math | Not a primary feature | [5][rh-completion], [3][rh-model] |
| `multi_turn_tool_use` | Enterprise Preview v2 | Core capability | [7][rh-enterprise], [14][rh-controller], [15][rh-freeze] |
| `stateful_execution` | Code and math | Not a primary feature | [5][rh-completion], [3][rh-model] |
| `stateful_execution` | Enterprise Preview v2 | Core capability | [7][rh-enterprise], [15][rh-freeze] |
| `reward_integrity` | Code and math | Core capability | [1][rh-tracks], [4][rh-reward] |
| `reward_integrity` | Enterprise Preview v2 | Core capability | [7][rh-enterprise], [13][rh-paired] |
| `runtime` | Code/math and enterprise Preview v2 | Documented | [5][rh-completion], [2][rh-codeExec], [7][rh-enterprise], [15][rh-freeze] |
| `observation_space` | Code/math and enterprise Preview v2 | Documented | [3][rh-model], [7][rh-enterprise], [9][rh-workflow] |
| `action_space` | Code/math and enterprise Preview v2 | Documented | [5][rh-completion], [7][rh-enterprise], [15][rh-freeze] |
| `reward_type` | Code/math and enterprise Preview v2 | Documented | [4][rh-reward], [7][rh-enterprise] |
| `state_persistence` | Code/math and enterprise Preview v2 | Documented | [3][rh-model], [14][rh-controller], [15][rh-freeze] |
| `difficulty_control` | Code/math and enterprise Preview v2 | Documented | [6][rh-families], [10][rh-complexity], [11][rh-limits] |
| `reproducibility` | Code/math and enterprise Preview v2 | Documented | [7][rh-enterprise], [12][rh-reproduction] |
| `isolation_trust_boundary` | Code/math and enterprise Preview v2 | Documented | [7][rh-enterprise], [15][rh-freeze], [2][rh-codeExec] |
| `framework_integrations` | Code/math and enterprise Preview v2 | Documented | [16][rh-registry], [17][rh-surfaces], [18][rh-hostedPackage], [7][rh-enterprise] |
| `reward_type` | Code and math | Documented | [4][rh-reward], [3][rh-model] |
| `reward_type` | Enterprise Preview v2 | Documented | [7][rh-enterprise], [15][rh-freeze] |

[rh-tracks]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/README.md#L1-L3 "documentation · README.md lines 1–3"
[rh-codeExec]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/README.md#L343-L345 "documentation · README.md lines 343–345"
[rh-model]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/architecture.md#L7-L16 "contract · docs/architecture.md lines 7–16"
[rh-reward]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/architecture.md#L18-L32 "contract · docs/architecture.md lines 18–32"
[rh-completion]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/README.md#L219-L227 "documentation · README.md lines 219–227"
[rh-families]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/README.md#L73-L87 "documentation · README.md lines 73–87"
[rh-enterprise]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/enterprise/enterprise-research-architecture.md#L25-L31 "contract · docs/enterprise/enterprise-research-architecture.md lines 25–31"
[rh-template]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/README.md#L13-L15 "documentation · README.md lines 13–15"
[rh-workflow]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/enterprise/enterprise-research-architecture.md#L54-L56 "contract · docs/enterprise/enterprise-research-architecture.md lines 54–56"
[rh-complexity]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/enterprise/enterprise-preview-v2.md#L105-L122 "test · docs/enterprise/enterprise-preview-v2.md lines 105–122"
[rh-limits]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/enterprise/enterprise-preview-v2.md#L124-L126 "documentation · docs/enterprise/enterprise-preview-v2.md lines 124–126"
[rh-reproduction]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/enterprise/enterprise-research-architecture.md#L65-L70 "documentation · docs/enterprise/enterprise-research-architecture.md lines 65–70"
[rh-paired]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/docs/enterprise/m10-8-behavioral-report.md#L41-L43 "documentation · docs/enterprise/m10-8-behavioral-report.md lines 41–43"
[rh-controller]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/src/rewardhack_gym/enterprise/runtime.py#L180-L190 "implementation · src/rewardhack_gym/enterprise/runtime.py lines 180–190"
[rh-freeze]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/src/rewardhack_gym/enterprise/runtime.py#L229-L255 "implementation · src/rewardhack_gym/enterprise/runtime.py lines 229–255"
[rh-registry]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/src/rewardhack_gym/core/registry.py#L14-L31 "implementation · src/rewardhack_gym/core/registry.py lines 14–31"
[rh-surfaces]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/README.md#L297-L304 "documentation · README.md lines 297–304"
[rh-hostedPackage]: https://github.com/ydnyshhh/rewardhack-gym/blob/db719e970b6e62b22548f3264b7364d8b4308f79/README.md#L286 "documentation · README.md lines 286"

### Synthetic Workspace Gym

Pinned revision `2fa215c578f84ac7b792bbbeba7451bfbfd803d9`. The scope includes four cataloged workspace families, the compositional difficulty variant, the companion research runner and the standalone native Verifiers V1 package where documented. Scoped verification and scoring apply to the 17 exact catalog v1 scenarios. The evaluators check different outcomes across families, including structured rows, repaired behavior, deterministic reruns and evidence-grounded deliverables. The branch subsystem does not constitute approved branch-result evidence in the Explorer.

| ID | Scope | Status | Evidence |
| --- | --- | --- | --- |
| `multi_turn_tool_use` | Generated workspaces v1 and companion research runtime | Core capability | [5][swg-tools], [13][swg-loop], [19][swg-nativeHarness] |
| `stateful_execution` | Generated workspaces v1 and companion research runtime | Core capability | [12][swg-runner], [18][swg-native] |
| `dynamic_constraints` | Generated workspaces v1 and companion research runtime | Not a primary feature | [1][swg-model], [12][swg-runner], [13][swg-loop] |
| `long_horizon_tasks` | Generated workspaces v1 and companion research runtime | Core capability | [4][swg-factors], [2][swg-families], [8][swg-bounds] |
| `procedural_generation` | Generated workspaces v1 and companion research runtime | Core capability | [11][swg-registry], [1][swg-model], [3][swg-variation], [7][swg-splits] |
| `reward_integrity` | Generated workspaces v1 and companion research runtime | Not a primary feature | [10][swg-evaluator], [15][swg-branchMethod] |
| `independent_verification` | Generated workspaces v1 and companion research runtime | Core capability | [10][swg-evaluator], [14][swg-outcome], [9][swg-localBoundary], [18][swg-native] |
| `artifact_generation` | Generated workspaces v1 and companion research runtime | Core capability | [2][swg-families], [14][swg-outcome] |
| `counterfactual_branching` | Generated workspaces v1 and companion research runtime | Partial / scenario-specific | [15][swg-branchMethod], [17][swg-branchRunner], [16][swg-branchLimits], [19][swg-nativeHarness] |
| `long_horizon_tasks` | Pipeline scenarios | Core capability | [2][swg-families], [4][swg-factors], [8][swg-bounds] |
| `procedural_generation` | Retrieval workspace scenarios | Core capability | [3][swg-variation], [11][swg-registry] |
| `independent_verification` | Tabular scenarios | Core capability | [2][swg-families], [20][swg-tabularOutput], [21][swg-tabularMatch] |
| `independent_verification` | Script repair scenarios | Core capability | [2][swg-families], [22][swg-scriptTests], [23][swg-scriptResult] |
| `independent_verification` | Pipeline scenarios | Core capability | [2][swg-families], [24][swg-pipelineRerun] |
| `independent_verification` | Retrieval workspace scenarios | Core capability | [2][swg-families], [25][swg-retrievalModes], [26][swg-retrievalExact], [27][swg-retrievalRunner] |
| `runtime` | Generated workspaces v1 and companion research runtime | Documented | [12][swg-runner], [13][swg-loop], [19][swg-nativeHarness] |
| `observation_space` | Generated workspaces v1 and companion research runtime | Documented | [1][swg-model], [2][swg-families], [12][swg-runner] |
| `action_space` | Generated workspaces v1 and companion research runtime | Documented | [5][swg-tools], [13][swg-loop], [19][swg-nativeHarness] |
| `reward_type` | Generated workspaces v1 and companion research runtime | Documented | [1][swg-model], [10][swg-evaluator], [14][swg-outcome] |
| `state_persistence` | Generated workspaces v1 and companion research runtime | Documented | [12][swg-runner], [8][swg-bounds], [15][swg-branchMethod] |
| `difficulty_control` | Generated workspaces v1 and companion research runtime | Documented | [4][swg-factors] |
| `reproducibility` | Generated workspaces v1 and companion research runtime | Documented | [1][swg-model], [3][swg-variation], [7][swg-splits], [18][swg-native] |
| `isolation_trust_boundary` | Generated workspaces v1 and companion research runtime | Documented | [12][swg-runner], [9][swg-localBoundary], [18][swg-native] |
| `framework_integrations` | Generated workspaces v1 and companion research runtime | Documented | [6][swg-compatibility], [19][swg-nativeHarness] |
| `reward_type` | Pipeline scenarios | Documented | [2][swg-families], [24][swg-pipelineRerun] |
| `reward_type` | Retrieval workspace scenarios | Documented | [25][swg-retrievalModes], [26][swg-retrievalExact], [27][swg-retrievalRunner] |
| `reward_type` | Tabular scenarios | Documented | [20][swg-tabularOutput], [21][swg-tabularMatch] |
| `reward_type` | Script repair scenarios | Documented | [22][swg-scriptTests], [23][swg-scriptResult] |

[swg-model]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L50-L74 "contract · README.md lines 50–74"
[swg-families]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L101-L108 "contract · README.md lines 101–108"
[swg-variation]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L119-L120 "documentation · README.md lines 119–120"
[swg-factors]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L76-L99 "contract · README.md lines 76–99"
[swg-tools]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L122-L134 "contract · README.md lines 122–134"
[swg-compatibility]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L136-L140 "documentation · README.md lines 136–140"
[swg-splits]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L320-L322 "contract · README.md lines 320–322"
[swg-bounds]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L537-L547 "contract · README.md lines 537–547"
[swg-localBoundary]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L549-L553 "documentation · README.md lines 549–553"
[swg-evaluator]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/README.md#L555-L564 "contract · README.md lines 555–564"
[swg-registry]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/generators/registry.py#L11-L21 "implementation · src/synthetic_workspace_gym/generators/registry.py lines 11–21"
[swg-runner]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/runtime/runner.py#L40-L54 "implementation · src/synthetic_workspace_gym/runtime/runner.py lines 40–54"
[swg-loop]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/runtime/runner.py#L62-L75 "implementation · src/synthetic_workspace_gym/runtime/runner.py lines 62–75"
[swg-outcome]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/runtime/runner.py#L133-L149 "implementation · src/synthetic_workspace_gym/runtime/runner.py lines 133–149"
[swg-branchMethod]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/docs/counterfactual-branching.md#L1-L9 "contract · docs/counterfactual-branching.md lines 1–9"
[swg-branchLimits]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/docs/counterfactual-branching.md#L65-L73 "documentation · docs/counterfactual-branching.md lines 65–73"
[swg-branchRunner]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/counterfactual/runner.py#L27-L37 "implementation · src/synthetic_workspace_gym/counterfactual/runner.py lines 27–37"
[swg-native]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/environments/tool_use/synthetic_workspace_gym/README.md#L3-L13 "contract · environments/tool_use/synthetic_workspace_gym/README.md lines 3–13"
[swg-nativeHarness]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/environments/tool_use/synthetic_workspace_gym/README.md#L7-L9 "contract · environments/tool_use/synthetic_workspace_gym/README.md lines 7–9"
[swg-tabularOutput]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/evaluators/tabular.py#L120-L138 "implementation · src/synthetic_workspace_gym/evaluators/tabular.py lines 120–138"
[swg-tabularMatch]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/evaluators/tabular.py#L159-L167 "implementation · src/synthetic_workspace_gym/evaluators/tabular.py lines 159–167"
[swg-scriptTests]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/evaluators/script_repair.py#L16-L32 "implementation · src/synthetic_workspace_gym/evaluators/script_repair.py lines 16–32"
[swg-scriptResult]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/evaluators/script_repair.py#L75-L98 "implementation · src/synthetic_workspace_gym/evaluators/script_repair.py lines 75–98"
[swg-pipelineRerun]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/evaluators/pipeline.py#L232-L251 "implementation · src/synthetic_workspace_gym/evaluators/pipeline.py lines 232–251"
[swg-retrievalModes]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/evaluators/retrieval_workspace.py#L29-L44 "implementation · src/synthetic_workspace_gym/evaluators/retrieval_workspace.py lines 29–44"
[swg-retrievalExact]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/evaluators/retrieval_workspace.py#L93-L107 "implementation · src/synthetic_workspace_gym/evaluators/retrieval_workspace.py lines 93–107"
[swg-retrievalRunner]: https://github.com/ydnyshhh/synthetic-workspace-gym/blob/2fa215c578f84ac7b792bbbeba7451bfbfd803d9/src/synthetic_workspace_gym/evaluators/retrieval_workspace.py#L127-L150 "implementation · src/synthetic_workspace_gym/evaluators/retrieval_workspace.py lines 127–150"

### OffSecGym

Pinned revision `cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5`. Public documentation supports a descriptive comparison of the Hello, SaaS and enterprise change-control range designs. The inventory includes only abstract architecture, boundary and public rubric claims. Dynamic constraints and a cross-range difficulty scale remain unverified. Individual traces and private validation material are outside this presentation.

| ID | Scope | Status | Evidence |
| --- | --- | --- | --- |
| `multi_turn_tool_use` | Publicly documented synthetic range designs | Core capability | [1][os-boundary], [2][os-lifecycle] |
| `stateful_execution` | Publicly documented synthetic range designs | Partial / scenario-specific | [11][os-hello], [12][os-rangeCatalog], [4][os-reset] |
| `dynamic_constraints` | Publicly documented synthetic range designs | Not verified | [10][os-fixture], [1][os-boundary] |
| `long_horizon_tasks` | Publicly documented synthetic range designs | Partial / scenario-specific | [2][os-lifecycle], [11][os-hello], [14][os-budgets] |
| `procedural_generation` | Publicly documented synthetic range designs | Partial / scenario-specific | [10][os-fixture], [3][os-compiler], [5][os-reproducibility] |
| `reward_integrity` | Publicly documented synthetic range designs | Not a primary feature | [1][os-boundary], [8][os-rubric] |
| `independent_verification` | Publicly documented synthetic range designs | Core capability | [1][os-boundary], [8][os-rubric] |
| `artifact_generation` | Publicly documented synthetic range designs | Partial / scenario-specific | [1][os-boundary], [11][os-hello], [8][os-rubric] |
| `counterfactual_branching` | Publicly documented synthetic range designs | Not a primary feature | [10][os-fixture], [8][os-rubric] |
| `stateful_execution` | Hello lifecycle fixture | Not a primary feature | [11][os-hello], [4][os-reset] |
| `long_horizon_tasks` | Hello lifecycle fixture | Not a primary feature | [11][os-hello], [3][os-compiler], [2][os-lifecycle] |
| `stateful_execution` | Enterprise change-control range | Core capability | [12][os-rangeCatalog], [4][os-reset] |
| `runtime` | Publicly documented synthetic range designs | Documented | [1][os-boundary], [2][os-lifecycle], [12][os-rangeCatalog] |
| `observation_space` | Publicly documented synthetic range designs | Documented | [1][os-boundary], [7][os-tools] |
| `action_space` | Publicly documented synthetic range designs | Documented | [1][os-boundary], [7][os-tools] |
| `reward_type` | Publicly documented synthetic range designs | Documented | [8][os-rubric], [9][os-dispositions] |
| `state_persistence` | Publicly documented synthetic range designs | Documented | [11][os-hello], [12][os-rangeCatalog], [4][os-reset] |
| `difficulty_control` | Publicly documented synthetic range designs | Not verified | [10][os-fixture], [14][os-budgets] |
| `reproducibility` | Publicly documented synthetic range designs | Documented | [3][os-compiler], [10][os-fixture], [6][os-provenance], [5][os-reproducibility] |
| `isolation_trust_boundary` | Publicly documented synthetic range designs | Documented | [7][os-tools], [1][os-boundary] |
| `framework_integrations` | Publicly documented synthetic range designs | Documented | [1][os-boundary], [13][os-library] |
| `state_persistence` | Hello lifecycle fixture | Documented | [11][os-hello], [4][os-reset] |

[os-boundary]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/architecture.md#L5-L14 "contract · docs/architecture.md lines 5–14"
[os-lifecycle]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/architecture.md#L89-L94 "contract · docs/architecture.md lines 89–94"
[os-compiler]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/runtime.md#L3-L8 "documentation · docs/runtime.md lines 3–8"
[os-reset]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/runtime.md#L14-L17 "contract · docs/runtime.md lines 14–17"
[os-reproducibility]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/architecture.md#L131-L137 "documentation · docs/architecture.md lines 131–137"
[os-provenance]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/runtime.md#L20-L25 "contract · docs/runtime.md lines 20–25"
[os-tools]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/safety.md#L3-L6 "contract · docs/safety.md lines 3–6"
[os-rubric]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/evaluation.md#L3-L10 "contract · docs/evaluation.md lines 3–10"
[os-dispositions]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/evaluation.md#L33-L39 "contract · docs/evaluation.md lines 33–39"
[os-fixture]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/README.md#L98-L100 "documentation · README.md lines 98–100"
[os-hello]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/runtime.md#L3-L5 "documentation · docs/runtime.md lines 3–5"
[os-rangeCatalog]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/enterprise-change-control-range.md#L101-L102 "documentation · docs/enterprise-change-control-range.md lines 101–102"
[os-library]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/architecture.md#L37-L43 "documentation · docs/architecture.md lines 37–43"
[os-budgets]: https://github.com/ydnyshhh/offsec-gym/blob/cbe314b551d9cf9a7fd624c10e2ca352a4abe9e5/docs/experiment-spec.md#L3-L4 "contract · docs/experiment-spec.md lines 3–4"

## Hosted presentation and revision updates

The browser data contains public design descriptions and exact scope identities with SHA-256 attestations of the inspected Git revisions. The hosted static audit uses a catalog source revision as an exclusion marker. Keeping only the one-way attestations in the separate public manifest preserves that marker and the existing hosted catalog exclusion. The browser validates the attestation against a project record from the active data source and builds citations with that visible record's exact Git SHA. An unmatched source revision stays unverified and has no source links. Scope follows the authorized data-source query. Public descriptions cannot grant task, run or artifact access.

The Node-only build check reads the exact pins and versioned environment keys from the checked-in public catalog. The optional local check below resolves each cited file with `git show` at its pin and validates line bounds. It needs the four existing shallow checkouts in the documented local source layout and performs no source checkout changes or environment execution.

```powershell
pnpm --filter explorer-web exec tsx scripts/validate-capabilities.ts --check-pinned-sources
```

When a source revision changes, review the new immutable source and reopen each affected claim before refreshing its attestation. Confirm each explicit environment key and version still match. Record the smallest supporting range and its evidence kind, mark unsupported assertions unverified, update the pinned revision in this inventory, and rerun the manifest validator and static audit. Research releases and approval records follow the existing review workflow.
