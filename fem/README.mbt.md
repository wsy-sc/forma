# Q4 plane-stress analysis

Use this package on its own to solve an **already specified physical density** or to check a displacement field exported by another solver. Filtering, design updates and stopping criteria live outside the finite-element package.

## One-cell traction test

Pin the top left node, restrain horizontal motion at the bottom left and pull the right edge with unit traction. Each right-hand node receives force 0.5. For unit stiffness and unit thickness the horizontal extension is 1, and the vertical contraction is 0.3.

```mbt check
///|
test "traction on one unit square" {
  let fixed : FixedArray[Bool] = [
    true, true, false, false, true, false, false, false,
  ]
  let load : FixedArray[Double] = [0.0, 0.0, 0.5, 0.0, 0.0, 0.0, 0.5, 0.0]
  let model = @fem.factor(1, 1, [1.0], fixed).unwrap()
  let sol = model.solve(load).unwrap()
  assert_true((sol.displacement[6] - 1.0).abs() < 1.0e-12)
  assert_true((sol.displacement[7] + 0.3).abs() < 1.0e-12)
  let report = @fem.audit(1, 1, [1.0], fixed, load, sol.displacement).unwrap()
  assert_true(report.residual < 1.0e-12)
  assert_true((report.stress[0] - 1.0).abs() < 1.0e-12)
}
```

Handle the Result values explicitly for user input. The example unwraps a known valid fixture.

## Geometry and units

The origin is at the top left. Positive x points right and positive y points down. Cell indices are y × nx + x. Node indices are y × (nx + 1) + x. Each node has an x component at twice the node index and a y component immediately after it. Arrays for constraints, forces, reactions and displacements all have 2(nx + 1)(ny + 1) entries. Every constrained component has prescribed displacement zero.

The mesh contains at most 32,768 unit squares with at most 128 cells on the shorter axis. The material is isotropic with ν = 0.3. The modulus of each cell is 10⁻⁹ + (1 − 10⁻⁹)ρ³ for physical density ρ in [0,1]. The floor keeps void nodes coupled, so a load carried by a near-void cell can produce enormous displacements. Check the load path before interpreting the result. This small-strain model does not account for yielding, contact or buckling.

## Reuse and verification

Factorization copies the input field and constraints. Reuse one factor for all independent load cases at a fixed density. After an edit or material update, build a new factor. Let n be the number of free equations and b = min(n, 2 min(nx,ny) + 6). The packed symmetric band uses n × b doubles. Factorization takes O(nb²) operations and each substitution takes O(nb). The solver integrates each element at four Gauss points and eliminates fixed components.

The audit never uses the assembled matrix. On a unit square centered at the origin, write the two bilinear displacement components as affine functions plus hₓxy and hᵧxy. Let εₓ, εᵧ and γ be center strains using engineering shear, and let G = (1 − ν)/2. Exact integration gives

    ce = [εₓ² + εᵧ² + 2νεₓεᵧ + Gγ² + (1+G)(hₓ² + hᵧ²)/12] / (1−ν²).

The corner forces are derivatives of E × ce / 2. Accumulating them recovers the reaction vector Ku − f for all components. The relative residual is ‖Ku − f‖₂ / ‖f‖₂, with both norms restricted to free components. A zero candidate under nonzero free load has zero work and zero energy, but a relative residual of one. An audit can return this result successfully. Apply a residual tolerance before accepting the candidate.

| Field | Meaning |
| --- | --- |
| compliance | fᵀu |
| energy | Σ E × ce = uᵀKu, twice the stored strain energy |
| ce | uₑᵀK₀uₑ before multiplication by the cell modulus, for compliance sensitivity |
| stress | Center von Mises value using the interpolated cell modulus. It does not bound peak stress. |
| reaction | Support reactions on fixed components and imbalance on free components |
| residual | Relative norm of the free imbalance |

For a fixed force vector the compliance derivative with respect to physical density is −3(1 − 10⁻⁹)ρ² × ce. A design-variable derivative additionally requires the adjoint of the density mapping, including passive regions.

## Exact binary geometry

Use `factor_solid` when checking a cut-out geometry. Each `true` cell represents a unit-modulus square. A `false` cell contributes exactly zero stiffness, energy and stress, even if all four corners also belong to retained cells. This is a separate analysis of the chosen grid geometry. The density optimizer continues to use SIMP and its positive modulus floor.

Inputs and results retain the original row-major grid layout. A node with no retained incident cell is removed from the linear system. Its load and displacement must both be zero, and its result fields are zero. An unused support cannot stabilize any component.

Each edge-connected body needs independent constraints against the two translations and one rotation. This check also covers unloaded islands. Components touching only at a corner are rejected, even when both have support. Separated, independently supported components are allowed. `audit_solid` repeats the geometry validation and evaluates the candidate field by closed-form integration.

Use `point_contacts(nx, ny, solid)` to draw all point-only contacts even when the solver rejects a geometry. The result lists distinct node indices in ascending row-major order. Node `i` has coordinates `(i % (nx + 1), i / (nx + 1))` using integer division. An all-void mask has no contacts.

```mbt check
///|
test "two-cell grid with one square cut away" {
  let cells : FixedArray[Bool] = [true, false]
  let fixed = FixedArray::make(12, false)
  fixed[0] = true
  fixed[1] = true
  fixed[6] = true
  let load = FixedArray::make(12, 0.0)
  load[2] = 0.5
  load[8] = 0.5
  let factor = @fem.factor_solid(2, 1, cells, fixed).unwrap()
  let s = factor.solve(load).unwrap()
  assert_true((s.compliance - 1.0).abs() < 1.0e-12)
  assert_true(s.stress[1] == 0.0 && s.ce[1] == 0.0)
  let report = @fem.audit_solid(2, 1, cells, fixed, load, s.displacement).unwrap()
  assert_true(report.residual < 1.0e-12)
}
```

## Physical quadrilateral panels

`factor_panel(nx, ny, solid, xy)` accepts a unit-height panel with width nx/ny, uniform outer nodes, a solid exterior rim and homogeneous left clamping. Supply physical node coordinates in interleaved row-major order, including the continuation through holes. `roller=true` releases left vertical motion except at the origin for an axial patch. Each active element uses its own mapped derivatives and four quadrature points. The full embedding must pass corner Jacobian checks.

`Panel::solve_tensor` returns physical center stresses. `Panel::edge_tensors` evaluates one-sided tensors at the requested edge midpoints. IDs 4e through 4e+3 refer to top, right, bottom and left of cell e. The two routines return triples in xx, yy, xy order. Use the root package's `mesh_study` for area, force, moment, load combination and nested-grid comparisons.
