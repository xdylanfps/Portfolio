// xDylanFPS portfolio: every word, list and link on the page lives in this file.
// Change the text between the quotes, save, and reload the page. Nothing else needs editing.
//
// The pieces shown out of the box are EXAMPLES made for this page: the models and effects are drawn live by
// the page's own code. To show your own work instead, give a "work" entry a picture or a video:
//     image: "assets/img/work/my-render.jpg"      (a still; click opens it large)
//     video: "assets/video/my-effect.mp4"         (plays muted on hover, opens large on click)
// and delete the "show" line of that entry.
window.XD_CONTENT = {
  name: "xDylanFPS",
  tagline: "Models · VFX · Scripts",
  status: "Open for commissions",
  lead: "Game-ready <b>3D models</b>, real-time <b>VFX</b> and the <b>scripts</b> that drive them. Nothing here is a video: every model and effect on this page is rendered live in your browser.",
  chips: ["Hard-surface 3D", "Game-ready assets", "Real-time VFX", "Gameplay scripting", "Unreal · Roblox"],

  // Shown under "The work" and in the footer while the page still carries the example pieces. Set to "" once it is all yours.
  exampleNote: "Example pieces, built for this page",

  about: {
    title: "I'm <em>Dylan</em>.",
    text: [
      "I make things for games: hard-surface models built to real scale, effects that sell the hit, and the code that ties them together.",
      "Every piece goes the whole way: blockout, high poly, a clean game mesh, textures, and into the engine with the logic that makes it play.",
    ],
    role: "3D artist · VFX artist · Gameplay scripter",
    tools: "Blender · Unreal · Roblox · Luau · C++ · Python",
  },

  // What I build: six cards. icon is one of: cube, spark, code, layers, target, wrench
  build: [
    { icon: "cube", title: "Hard-surface models", text: "Weapons, drones, props and machines with layered panels, real fasteners and mechanics that look like they work.", tags: ["Blender", "Real-world scale", "Clean topology"] },
    { icon: "layers", title: "Game-ready pipeline", text: "High poly baked onto a tidy game mesh: sensible UVs, one PBR texture set and LODs that keep the silhouette.", tags: ["Retopology", "UVs", "Bakes", "LODs"] },
    { icon: "spark", title: "Real-time VFX", text: "Muzzle flashes, impacts, energy and fire, built to read in a fight and to stay cheap on the frame.", tags: ["Niagara", "Shaders", "Flipbooks"] },
    { icon: "code", title: "Gameplay scripting", text: "Weapons, recoil, health, pickups and UI logic, written to be replicated, tested and easy to tune.", tags: ["Luau", "Unreal C++", "Blueprints"] },
    { icon: "target", title: "Weapon feel", text: "Recoil patterns, camera kick, hit feedback and timing: the small numbers that make a gun feel right.", tags: ["Springs", "Curves", "Playtests"] },
    { icon: "wrench", title: "Tools", text: "Small scripts that take the boring steps out of a pipeline: batch exports, naming checks, budgets.", tags: ["Python", "Blender add-ons"] },
  ],

  // The work grid. kind: model | vfx | script. show: the built-in example it opens.
  work: [
    { kind: "model", show: "drone", title: "Kestrel-4 Recon Drone", text: "Quad-rotor scout with a gimballed camera." },
    { kind: "vfx", show: "muzzle", title: "Muzzle Flash + Tracers", text: "Burst fire with smoke and tracer rounds." },
    { kind: "model", show: "sidearm", title: "VX-9 Sidearm", text: "Compensated pistol with an under-barrel light." },
    { kind: "script", show: "recoil", title: "Recoil Controller", text: "Spring-driven camera kick with a spray pattern." },
    { kind: "vfx", show: "plasma", title: "Plasma Orb", text: "A contained charge, arcing at the shell." },
    { kind: "model", show: "crate", title: "Supply Crate Mk II", text: "Stackable field crate with steel corners." },
    { kind: "vfx", show: "shock", title: "Shockwave", text: "Ground burst with a dust ring." },
    { kind: "model", show: "cell", title: "Arc Cell", text: "Portable energy cell in a roll cage." },
    { kind: "script", show: "health", title: "Health Component", text: "Replicated health with damage events." },
    { kind: "vfx", show: "arc", title: "Arc Lightning", text: "A live arc between two pylons." },
    { kind: "model", show: "grenade", title: "Pulse Grenade", text: "Ribbed shell, fuse, lever and pin." },
    { kind: "vfx", show: "fire", title: "Flame Jet", text: "Pressurised fire with embers and smoke." },
    { kind: "script", show: "export", title: "Batch Exporter", text: "One FBX per asset, with budget checks." },
    { kind: "vfx", show: "portal", title: "Rift Portal", text: "A spiral tear with orbiting sparks." },
    { kind: "script", show: "shader", title: "Shockwave Shader", text: "The GLSL behind the effect above." },
  ],

  process: [
    { title: "Blockout", text: "Big shapes at real size. If the silhouette is wrong, nothing else matters." },
    { title: "High poly", text: "Panels, bevels, fasteners. Every part has a reason to be there." },
    { title: "Game mesh", text: "Clean topology, hidden seams, UVs that share space, LODs." },
    { title: "Textures", text: "Wear where hands and weather would put it. Print stays in the texture." },
    { title: "In engine", text: "Materials, effects and the scripts that make it do something." },
  ],

  loadout: ["Blender", "Unreal Engine 5", "Roblox Studio", "Niagara", "Substance Painter", "Luau", "C++", "Python", "GLSL"],

  contact: {
    title: "Got a project? <em>Lock in.</em>",
    text: "Models, effects or scripts, one piece or the whole set. Tell me what you're building.",
    // Put the full address in url (https://...). A tile with an empty url says so when it is clicked.
    links: [
      { label: "Discord", handle: "xdyllan_1227", url: "" },
      { label: "YouTube", handle: "xDylanFPS", url: "" },
      { label: "X", handle: "@xDylanFPS", url: "" },
      { label: "Email", handle: "xdylanfps@gmail.com", url: "" },
    ],
  },

  // The script viewer. id "shader" is filled in by the page with the effect's real source.
  scripts: [
    {
      id: "recoil", file: "RecoilController.luau", lang: "luau", note: "Roblox · the lab on the right runs this same spring",
      code: `--!strict
-- RecoilController: spring-driven camera recoil with a learnable spray pattern.
local RunService = game:GetService("RunService")

export type Pattern = { Vector2 }

local RecoilController = {}
RecoilController.__index = RecoilController

local STIFFNESS = 180    -- how hard the camera pulls back to centre
local DAMPING = 22       -- how quickly the kick settles
local RESET_TIME = 0.35  -- seconds without firing before the pattern restarts

function RecoilController.new(camera: Camera, pattern: Pattern)
	local self = setmetatable({}, RecoilController)
	self.camera = camera
	self.pattern = pattern
	self.shot = 0
	self.lastShot = 0
	self.offset = Vector2.zero    -- degrees: X = yaw, Y = pitch
	self.velocity = Vector2.zero
	self.applied = Vector2.zero
	self.connection = RunService.RenderStepped:Connect(function(dt)
		self:step(dt)
	end)
	return self
end

-- Call once per bullet.
function RecoilController:fire(spread: number)
	local now = os.clock()
	if now - self.lastShot > RESET_TIME then
		self.shot = 0
	end
	self.lastShot = now
	self.shot = math.min(self.shot + 1, #self.pattern)

	local kick = self.pattern[self.shot]
	local jitter = Vector2.new(math.random() - 0.5, math.random() - 0.5) * spread
	self.velocity += (kick + jitter) * 60
end

function RecoilController:step(dt: number)
	-- A damped spring back to zero. Velocity first, then position, so it stays stable at low frame rates.
	local accel = -self.offset * STIFFNESS - self.velocity * DAMPING
	self.velocity += accel * dt
	self.offset += self.velocity * dt

	local delta = self.offset - self.applied
	self.applied = self.offset
	self.camera.CFrame *= CFrame.Angles(math.rad(delta.Y), math.rad(-delta.X), 0)
end

function RecoilController:destroy()
	self.connection:Disconnect()
end

return RecoilController`,
    },
    {
      id: "health", file: "HealthComponent.cpp", lang: "cpp", note: "Unreal Engine 5 · server-authoritative, replicated",
      code: `// HealthComponent.h: replicated health with server-authoritative damage.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "HealthComponent.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_ThreeParams(FOnHealthChanged, float, NewHealth, float, Delta, AActor*, Causer);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FOnDeath, AActor*, Killer);

UCLASS(ClassGroup = (Combat), meta = (BlueprintSpawnableComponent))
class UHealthComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	UHealthComponent();

	UPROPERTY(BlueprintAssignable) FOnHealthChanged OnHealthChanged;
	UPROPERTY(BlueprintAssignable) FOnDeath OnDeath;

	UFUNCTION(BlueprintPure) float GetHealthPercent() const { return MaxHealth > 0.f ? Health / MaxHealth : 0.f; }
	UFUNCTION(BlueprintPure) bool IsDead() const { return bDead; }

protected:
	virtual void BeginPlay() override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutProps) const override;

	UFUNCTION() void HandleAnyDamage(AActor* Damaged, float Damage, const UDamageType* Type, AController* InstigatedBy, AActor* Causer);
	UFUNCTION() void OnRep_Health(float OldHealth);

	UPROPERTY(EditDefaultsOnly, Category = "Health") float MaxHealth = 100.f;
	UPROPERTY(ReplicatedUsing = OnRep_Health) float Health = 100.f;
	UPROPERTY(Replicated) bool bDead = false;
};

// HealthComponent.cpp
#include "HealthComponent.h"
#include "Net/UnrealNetwork.h"

UHealthComponent::UHealthComponent()
{
	PrimaryComponentTick.bCanEverTick = false;
	SetIsReplicatedByDefault(true);
}

void UHealthComponent::BeginPlay()
{
	Super::BeginPlay();
	Health = MaxHealth;
	if (GetOwnerRole() == ROLE_Authority)
	{
		GetOwner()->OnTakeAnyDamage.AddDynamic(this, &UHealthComponent::HandleAnyDamage);
	}
}

void UHealthComponent::HandleAnyDamage(AActor*, float Damage, const UDamageType*, AController* InstigatedBy, AActor* Causer)
{
	if (bDead || Damage <= 0.f) { return; }

	const float Old = Health;
	Health = FMath::Clamp(Health - Damage, 0.f, MaxHealth);
	OnHealthChanged.Broadcast(Health, Health - Old, Causer);   // server; clients hear it from OnRep_Health

	if (Health <= 0.f)
	{
		bDead = true;
		OnDeath.Broadcast(InstigatedBy ? InstigatedBy->GetPawn() : Causer);
	}
}

void UHealthComponent::OnRep_Health(float OldHealth)
{
	OnHealthChanged.Broadcast(Health, Health - OldHealth, nullptr);
}

void UHealthComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutProps) const
{
	Super::GetLifetimeReplicatedProps(OutProps);
	DOREPLIFETIME(UHealthComponent, Health);
	DOREPLIFETIME(UHealthComponent, bDead);
}`,
    },
    {
      id: "export", file: "batch_export.py", lang: "python", note: "Blender · one FBX per asset, with the checks an engine cares about",
      code: `"""Export every collection under 'Export' as its own FBX, with the checks a game engine cares about."""
import bpy
from pathlib import Path

OUT = Path(bpy.path.abspath("//export"))
TRI_BUDGET = 30_000


def problems(obj: bpy.types.Object) -> list[str]:
    found = []
    if any(abs(s - 1.0) > 1e-4 for s in obj.scale):
        found.append("scale is not applied")
    if not obj.data.uv_layers:
        found.append("no UV map")
    if not obj.data.materials:
        found.append("no material")
    return found


def triangles(objects) -> int:
    deps = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in objects:
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
        evaluated.to_mesh_clear()
    return total


def export(collection: bpy.types.Collection) -> None:
    meshes = [o for o in collection.all_objects if o.type == "MESH"]
    for obj in meshes:
        for issue in problems(obj):
            print(f"  ! {obj.name}: {issue}")

    tris = triangles(meshes)
    flag = "OVER BUDGET" if tris > TRI_BUDGET else "ok"
    print(f"{collection.name}: {len(meshes)} meshes, {tris:,} tris ({flag})")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    OUT.mkdir(exist_ok=True)
    bpy.ops.export_scene.fbx(
        filepath=str(OUT / f"SM_{collection.name}.fbx"),
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        mesh_smooth_type="FACE",
        use_mesh_modifiers=True,
        add_leaf_bones=False,
        bake_anim=False,
    )


root = bpy.data.collections.get("Export")
if root is None:
    raise SystemExit("Make a collection called 'Export' and put one collection per asset inside it.")
for child in root.children:
    export(child)`,
    },
    { id: "shader", file: "shockwave.frag", lang: "glsl", note: "GLSL · this is the code drawing the Shockwave effect on this page", code: "" },
  ],
};
