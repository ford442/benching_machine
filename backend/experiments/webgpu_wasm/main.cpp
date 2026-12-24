// WebGPU dispatch-overhead benchmark, C++ side.
//
// Built against Dawn's webgpu_cpp.h through Emscripten's `emdawnwebgpu` port.
// (The older `-s USE_WEBGPU=1` bindings were removed from Emscripten.)
//
// The JS counterpart is generativeShaderOverheadJS() in
// public/webgpu-benchmarks.js. Keep the two loops identical: same shader, same
// calls per frame, same adapter options, no per-frame labels, same warm-up.
//
// Everything that waits is asynchronous. WebGPU callbacks are delivered from
// the browser event loop, so C++ must return to JS before one can fire: a
// synchronous wait would never finish. The caller starts a step, then polls.

#include <cstdint>
#include <cstdio>
#include <string>
#include <string_view>
#include <utility>

#include <webgpu/webgpu_cpp.h>
#include <emscripten/emscripten.h>

namespace {

wgpu::Instance g_instance;
wgpu::Adapter g_adapter;
wgpu::Device g_device;
wgpu::Queue g_queue;

wgpu::ShaderModule g_shaderModule;
wgpu::BindGroupLayout g_bindGroupLayout;
wgpu::PipelineLayout g_pipelineLayout;
wgpu::ComputePipeline g_pipeline;
wgpu::Buffer g_outputBuffer;
wgpu::Buffer g_timeBuffer;
wgpu::BindGroup g_bindGroup;

enum class DeviceState { Idle, Pending, Ready, Failed };
enum class RunState { Idle = 0, WarmingUp = 1, Measuring = 2, Done = 3, Failed = -1 };

DeviceState g_deviceState = DeviceState::Idle;
RunState g_runState = RunState::Idle;
std::string g_lastError;

// Bumped on every (re)initialisation, so a late callback from an attempt the
// caller gave up on cannot touch the state of the current one.
uint32_t g_generation = 0;

int g_numFrames = 0;
double g_startMs = 0.0;
double g_encodeMs = 0.0;
double g_totalMs = 0.0;

constexpr uint32_t kElementCount = 1024;
constexpr int kWarmUpFrames = 100;
constexpr uint32_t kWorkgroupSize = 64;
constexpr uint32_t kDispatchWorkgroups = kElementCount / kWorkgroupSize;

const char* kGenerativeShaderWGSL = R"(
@group(0) @binding(0) var<uniform> time: f32;
@group(0) @binding(1) var<storage, read_write> output: array<f32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
    let idx = global_id.x;
    output[idx] = sin(f32(idx) * time) * cos(f32(idx) + time);
}
)";

void setError(const char* what, wgpu::StringView message) {
    g_lastError = what;
    const std::string_view detail = message;
    if (!detail.empty()) {
        g_lastError += ": ";
        g_lastError += detail;
    }
    std::printf("[webgpu_wasm] %s\n", g_lastError.c_str());
}

void failDevice(const char* what, wgpu::StringView message) {
    setError(what, message);
    g_deviceState = DeviceState::Failed;
    if (g_runState != RunState::Done) {
        g_runState = RunState::Failed;
    }
}

void requestDevice(uint32_t generation) {
    wgpu::DeviceDescriptor descriptor{};
    descriptor.label = "benching_machine_webgpu_wasm_device";
    descriptor.SetDeviceLostCallback(
        wgpu::CallbackMode::AllowSpontaneous,
        [generation](const wgpu::Device&, wgpu::DeviceLostReason, wgpu::StringView message) {
            if (generation == g_generation) {
                failDevice("device lost", message);
            }
        });
    // A validation error means the frames did no work, so the timing is void.
    // Captureless by API contract; errors only arise from the current device.
    descriptor.SetUncapturedErrorCallback(
        [](const wgpu::Device&, wgpu::ErrorType, wgpu::StringView message) {
            failDevice("uncaptured device error", message);
        });

    g_adapter.RequestDevice(
        &descriptor, wgpu::CallbackMode::AllowSpontaneous,
        [generation](wgpu::RequestDeviceStatus status, wgpu::Device device, wgpu::StringView message) {
            if (generation != g_generation) {
                return;
            }
            if (status != wgpu::RequestDeviceStatus::Success || !device) {
                failDevice("requestDevice failed", message);
                return;
            }
            g_device = std::move(device);
            g_queue = g_device.GetQueue();
            g_deviceState = DeviceState::Ready;
        });
}

void requestAdapter() {
    const uint32_t generation = ++g_generation;
    g_deviceState = DeviceState::Pending;
    g_runState = RunState::Idle;
    g_lastError.clear();
    g_device = nullptr;
    g_queue = nullptr;

    if (!g_instance) {
        g_instance = wgpu::CreateInstance();
    }

    // Default options, like navigator.gpu.requestAdapter() on the JS side, so
    // both racks are measured on the same adapter.
    g_instance.RequestAdapter(
        nullptr, wgpu::CallbackMode::AllowSpontaneous,
        [generation](wgpu::RequestAdapterStatus status, wgpu::Adapter adapter, wgpu::StringView message) {
            if (generation != g_generation) {
                return;
            }
            if (status != wgpu::RequestAdapterStatus::Success || !adapter) {
                failDevice("requestAdapter failed", message);
                return;
            }
            g_adapter = std::move(adapter);
            requestDevice(generation);
        });
}

void createBenchmarkResources() {
    wgpu::ShaderSourceWGSL wgslDescriptor{};
    wgslDescriptor.code = kGenerativeShaderWGSL;

    wgpu::ShaderModuleDescriptor shaderModuleDescriptor{};
    shaderModuleDescriptor.nextInChain = &wgslDescriptor;
    shaderModuleDescriptor.label = "webgpu_wasm_generative_shader";
    g_shaderModule = g_device.CreateShaderModule(&shaderModuleDescriptor);

    wgpu::BindGroupLayoutEntry layoutEntries[2]{};
    layoutEntries[0].binding = 0;
    layoutEntries[0].visibility = wgpu::ShaderStage::Compute;
    layoutEntries[0].buffer.type = wgpu::BufferBindingType::Uniform;

    layoutEntries[1].binding = 1;
    layoutEntries[1].visibility = wgpu::ShaderStage::Compute;
    layoutEntries[1].buffer.type = wgpu::BufferBindingType::Storage;

    wgpu::BindGroupLayoutDescriptor bindGroupLayoutDescriptor{};
    bindGroupLayoutDescriptor.label = "webgpu_wasm_generative_bind_group_layout";
    bindGroupLayoutDescriptor.entryCount = 2;
    bindGroupLayoutDescriptor.entries = layoutEntries;
    g_bindGroupLayout = g_device.CreateBindGroupLayout(&bindGroupLayoutDescriptor);

    wgpu::PipelineLayoutDescriptor pipelineLayoutDescriptor{};
    pipelineLayoutDescriptor.label = "webgpu_wasm_generative_pipeline_layout";
    pipelineLayoutDescriptor.bindGroupLayoutCount = 1;
    pipelineLayoutDescriptor.bindGroupLayouts = &g_bindGroupLayout;
    g_pipelineLayout = g_device.CreatePipelineLayout(&pipelineLayoutDescriptor);

    wgpu::ComputePipelineDescriptor pipelineDescriptor{};
    pipelineDescriptor.label = "webgpu_wasm_generative_pipeline";
    pipelineDescriptor.layout = g_pipelineLayout;
    pipelineDescriptor.compute.module = g_shaderModule;
    pipelineDescriptor.compute.entryPoint = "main";
    g_pipeline = g_device.CreateComputePipeline(&pipelineDescriptor);

    wgpu::BufferDescriptor outputBufferDescriptor{};
    outputBufferDescriptor.label = "webgpu_wasm_generative_output";
    outputBufferDescriptor.size = kElementCount * sizeof(float);
    outputBufferDescriptor.usage = wgpu::BufferUsage::Storage | wgpu::BufferUsage::CopySrc;
    g_outputBuffer = g_device.CreateBuffer(&outputBufferDescriptor);

    wgpu::BufferDescriptor timeBufferDescriptor{};
    timeBufferDescriptor.label = "webgpu_wasm_generative_time";
    timeBufferDescriptor.size = sizeof(float);
    timeBufferDescriptor.usage = wgpu::BufferUsage::Uniform | wgpu::BufferUsage::CopyDst;
    g_timeBuffer = g_device.CreateBuffer(&timeBufferDescriptor);

    wgpu::BindGroupEntry bindGroupEntries[2]{};
    bindGroupEntries[0].binding = 0;
    bindGroupEntries[0].buffer = g_timeBuffer;
    bindGroupEntries[0].offset = 0;
    bindGroupEntries[0].size = sizeof(float);

    bindGroupEntries[1].binding = 1;
    bindGroupEntries[1].buffer = g_outputBuffer;
    bindGroupEntries[1].offset = 0;
    bindGroupEntries[1].size = kElementCount * sizeof(float);

    wgpu::BindGroupDescriptor bindGroupDescriptor{};
    bindGroupDescriptor.label = "webgpu_wasm_generative_bind_group";
    bindGroupDescriptor.layout = g_bindGroupLayout;
    bindGroupDescriptor.entryCount = 2;
    bindGroupDescriptor.entries = bindGroupEntries;
    g_bindGroup = g_device.CreateBindGroup(&bindGroupDescriptor);
}

void encodeAndSubmitFrames(int numFrames) {
    for (int frame = 0; frame < numFrames; ++frame) {
        const float time = static_cast<float>(frame) * 0.016f;

        // Every g_queue / encoder / pass call below crosses from WASM into the
        // JS WebGPU binding. That crossing is what this benchmark measures.
        g_queue.WriteBuffer(g_timeBuffer, 0, &time, sizeof(time));

        wgpu::CommandEncoder encoder = g_device.CreateCommandEncoder();
        wgpu::ComputePassEncoder pass = encoder.BeginComputePass();
        pass.SetPipeline(g_pipeline);
        pass.SetBindGroup(0, g_bindGroup);
        pass.DispatchWorkgroups(kDispatchWorkgroups);
        pass.End();

        wgpu::CommandBuffer commands = encoder.Finish();
        g_queue.Submit(1, &commands);
    }
}

template <typename F>
void whenQueueDrained(F next) {
    const uint32_t generation = g_generation;
    g_queue.OnSubmittedWorkDone(
        wgpu::CallbackMode::AllowSpontaneous,
        [generation, next](wgpu::QueueWorkDoneStatus status, wgpu::StringView message) {
            if (generation != g_generation || g_runState == RunState::Failed) {
                return;
            }
            if (status != wgpu::QueueWorkDoneStatus::Success) {
                setError("waiting for submitted work failed", message);
                g_runState = RunState::Failed;
                return;
            }
            next();
        });
}

void startMeasuring() {
    g_runState = RunState::Measuring;
    g_startMs = emscripten_get_now();
    encodeAndSubmitFrames(g_numFrames);
    g_encodeMs = emscripten_get_now() - g_startMs;

    whenQueueDrained([] {
        g_totalMs = emscripten_get_now() - g_startMs;
        g_runState = RunState::Done;
    });
}

} // namespace

extern "C" {

// Start requesting a device. Safe to call again after a failure or a timeout:
// it abandons the previous attempt. A ready device is kept.
EMSCRIPTEN_KEEPALIVE
void initializeWebGPUDevice() {
    if (g_deviceState != DeviceState::Ready) {
        requestAdapter();
    }
}

EMSCRIPTEN_KEEPALIVE
int isWebGPUDeviceReady() {
    return g_deviceState == DeviceState::Ready ? 1 : 0;
}

EMSCRIPTEN_KEEPALIVE
int hasWebGPUDeviceFailed() {
    return g_deviceState == DeviceState::Failed ? 1 : 0;
}

EMSCRIPTEN_KEEPALIVE
const char* getLastWebGPUError() {
    return g_lastError.c_str();
}

// Start a run. Returns 1 if started, 0 if not (no device, bad argument, or a
// run in progress). Poll getRunState() until it is 3 (done) or -1 (failed).
EMSCRIPTEN_KEEPALIVE
int startGenerativeShaderOverhead(int numFrames) {
    if (numFrames <= 0 || g_deviceState != DeviceState::Ready ||
        g_runState == RunState::WarmingUp || g_runState == RunState::Measuring) {
        return 0;
    }

    g_numFrames = numFrames;
    g_encodeMs = 0.0;
    g_totalMs = 0.0;
    g_runState = RunState::WarmingUp;
    createBenchmarkResources();

    // Untimed: absorbs pipeline compilation.
    encodeAndSubmitFrames(kWarmUpFrames);
    whenQueueDrained(startMeasuring);
    return 1;
}

EMSCRIPTEN_KEEPALIVE
int getRunState() {
    return static_cast<int>(g_runState);
}

// CPU time to encode and submit every frame.
EMSCRIPTEN_KEEPALIVE
double getEncodeMs() {
    return g_encodeMs;
}

// The same, plus the wait until the GPU has finished all of it.
EMSCRIPTEN_KEEPALIVE
double getTotalMs() {
    return g_totalMs;
}

}
