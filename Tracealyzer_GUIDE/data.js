// Complete offline dataset for Tracealyzer 4 Essentials & Cookbook
// Every entry includes a real-world scenario, verified implementation, and beginner pitfall.

window.TRACEALYZER_DATA = {
  sections: [
    {
      title: "TERMINOLOGY & CONCEPTS",
      group: "tools",
      items: [
        {
          name: "Actor",
          short: "Task, thread, or ISR",
          realWorld: "In an industrial motor controller running FreeRTOS with 6 tasks (MotorPID, CAN_Rx, Logger, etc.) and 2 hardware interrupts (ADC_DMA_IRQ, Timer1_IRQ), Tracealyzer treats all 8 execution contexts uniformly as 'Actors'.",
          lang: "Tracealyzer UI",
          code: "// Every task & traced ISR becomes an Actor in Tracealyzer:\nxTaskCreate(vMotorPidTask, \"MotorPID\", 512, NULL, 4, NULL);\nxTaskCreate(vCanRxTask,    \"CAN_Rx\",   512, NULL, 3, NULL);\n\n// Registered ISR also becomes an Actor lane:\nxTraceISRRegister(\"ADC_DMA_IRQ\", 6, &xAdcIsrHandle);",
          pitfall: "Untraced ISRs do not get their own Actor lane—their CPU time gets charged to whichever task they interrupted."
        },
        {
          name: "Fragment",
          short: "Uninterrupted run rectangle",
          realWorld: "Your CAN_Rx task runs for 120 us, gets preempted by ADC_DMA_IRQ for 15 us, then resumes for 80 us. Trace View draws two colored rectangles for CAN_Rx—each rectangle is one Fragment.",
          lang: "Tracealyzer UI",
          code: "// Inspecting Fragments in Tracealyzer:\n// 1. Open Trace View (Vertical Gantt 'G' or Merged 'M')\n// 2. Click any colored rectangle -> Selection Details shows:\n//    - Fragment Start / End / Duration\n//    - Parent Actor Instance #",
          pitfall: "A single task cycle can consist of many fragments; look at Fragmentation count in Statistics Report to see how often it was interrupted."
        },
        {
          name: "Actor Instance",
          short: "One loop cycle or ISR run",
          realWorld: "A 100 Hz sensor-fusion task wakes on a semaphore, reads IMU data, updates a Kalman filter, and waits again. That entire wake-to-sleep cycle (even if preempted 3 times) is 1 Actor Instance.",
          lang: "C (FreeRTOS)",
          code: "void vImuTask(void *pvParameters) {\n    for (;;) {\n        // Blocks here -> ends previous Instance, starts new one when unblocked\n        if (xSemaphoreTake(xImuReadySem, portMAX_DELAY) == pdTRUE) {\n            read_imu_spi();\n            run_kalman_filter();\n        }\n    }\n}",
          pitfall: "If a task polls in a tight loop without blocking on a queue/semaphore/delay, Tracealyzer merges the entire trace into 1 giant instance unless you call xTraceTaskInstanceFinishedNow()."
        },
        {
          name: "Instance Finish (IFE)",
          short: "Blocking wait/delay ends cycle",
          realWorld: "A communications task takes a Mutex mid-cycle to update shared telemetry, then finishes by calling vTaskDelay(10). Tracealyzer splits the instance at vTaskDelay, NOT at the Mutex take.",
          lang: "C (FreeRTOS)",
          code: "void vCommsTask(void *pv) {\n    for (;;) {\n        xSemaphoreTake(xTelemetryMutex, portMAX_DELAY); // NOT an IFE\n        update_shared_struct();\n        xSemaphoreGive(xTelemetryMutex);\n\n        vTaskDelay(pdMS_TO_TICKS(10)); // Default IFE -> ends Actor Instance!\n    }\n}",
          pitfall: "Blocking on a Mutex is intentionally NOT treated as an Instance Finish Event so mutex contention shows up as Fragmentation inside the cycle."
        },
        {
          name: "Execution Time",
          short: "Pure CPU time minus preemptions",
          realWorld: "You need to know if your AES encryption function fits inside a 500 us CPU budget even when higher-priority ISRs interrupt it.",
          lang: "Tracealyzer UI",
          code: "// Check pure CPU cost without preemption noise:\n// 1. Views -> Actor Statistics Report -> select task\n// 2. Compare Execution Time (pure CPU) vs Response Time (wall-clock)\n// 3. Or run in Ctrl+F (TQL):\nactor EncryptTask where exec is max",
          pitfall: "Execution Time includes time spent in any untraced ISRs that fire during that task. Trace critical ISRs for exact numbers."
        },
        {
          name: "Response Time",
          short: "Ready/start until finish",
          realWorld: "A safety brake task must finish within 2.0 ms of receiving an emergency CAN frame. Even if its Execution Time is only 150 us, preemption could push Response Time to 3.1 ms.",
          lang: "TQL & Config",
          code: "// 1. Ensure Ready events are enabled in trcConfig.h:\n#define TRC_CFG_INCLUDE_READY_EVENTS 1\n\n// 2. Find worst-case deadline misses in Finder (Ctrl+F):\nactor BrakeTask where resp > 2000",
          pitfall: "If TRC_CFG_INCLUDE_READY_EVENTS is 0, Response Time excludes the time the task waited in the Ready queue before first running."
        },
        {
          name: "Fragmentation",
          short: "Fragments inside one instance",
          realWorld: "A UART packet parser normally runs in 1 piece (Fragmentation = 1), but occasionally stalls (Fragmentation = 14) due to high-rate SPI DMA interrupts.",
          lang: "TQL",
          code: "// Find instances split into more than 5 fragments:\nactor UartParser where frag > 5\n\n// Or inspect max Fragmentation in:\n// Views -> Actor Statistics Report -> Fragmentation column",
          pitfall: "High fragmentation isn't always a bug for low-priority tasks, but on real-time tasks it reveals preemption or lock-contention hot spots."
        },
        {
          name: "Periodicity",
          short: "Start-to-start cycle interval",
          realWorld: "Your 1 kHz motor control task should start every 1000 us. Checking Periodicity min/max reveals if timer jitter causes 850 us / 1150 us swings.",
          lang: "Tracealyzer UI",
          code: "// Check control-loop jitter:\n// 1. Views -> Actor Instance Graphs\n// 2. Top dropdown -> select 'Periodicity'\n// 3. Look for spikes above/below 1000 us and click dot to inspect",
          pitfall: "Requires offline/stopped trace (not calculated in real time during live streaming)."
        },
        {
          name: "Separation",
          short: "End-to-start gap (0 = back-to-back)",
          realWorld: "Checking whether an idle-time background scrubber leaves enough gap between runs or runs back-to-back (Separation = 0), starving lower-priority work.",
          lang: "Tracealyzer UI",
          code: "// Inspect idle slack between runs:\n// Views -> Actor Statistics Report -> Separation (Min / Avg / Max)\n// Or Views -> Actor Instance Graphs -> Property: Separation",
          pitfall: "A Minimum Separation near 0 means a task barely finished before its next trigger arrived—you are close to 100% overload."
        },
        {
          name: "View Port",
          short: "Synced window (Details/Overview)",
          realWorld: "You keep Trace View zoomed in to 2 ms ('Details' View Port) while CPU Load Graph shows 10 seconds ('Overview' View Port), and create a 'Custom' View Port to compare two error bursts side-by-side.",
          lang: "Tracealyzer UI",
          code: "// Pause live updates on one view while streaming:\n// In view menu -> Sync -> Unsynchronized\n//\n// Create an independent synced group:\n// View menu -> Sync -> Custom... -> assign other views to it",
          pitfall: "Changing a view's View Port also syncs its Filter to that View Port unless you enable Sync -> Unsynchronized Filter."
        },
        {
          name: "Field",
          short: "Lane/column inside Trace View",
          realWorld: "You want to view CPU0 Scheduling, Event Labels, a MotorFSM State Machine lane, and live CPU Load all aligned on the exact same vertical timeline.",
          lang: "Tracealyzer UI",
          code: "// Customize Trace View columns/lanes:\n// 1. View -> Add Field -> Interval field (pick MotorFSM)\n// 2. View -> Add Field -> Metrics field (pick CPU Load)\n// 3. View -> Setup Fields to reorder (keep Events to the RIGHT of Scheduling)",
          pitfall: "An Events field only displays events from Scheduling fields to its LEFT—never move Events to the far left."
        }
      ]
    },
    {
      title: "RECORDER LIFECYCLE & CONTROL",
      group: "target",
      items: [
        {
          name: "trcRecorder.h",
          short: "Main public C API header",
          realWorld: "Adding TraceRecorder calls to application drivers, ISRs, and tasks cleanly without needing internal headers.",
          lang: "C",
          code: "#include \"FreeRTOS.h\"\n#include \"task.h\"\n#include \"trcRecorder.h\"  // Single header exposes all TraceRecorder APIs\n\n// Safe even when TRC_USE_TRACEALYZER_RECORDER == 0 (compiles to no-ops!)",
          pitfall: "Always include FreeRTOS.h (or your RTOS header) before trcRecorder.h when FreeRTOSConfig.h includes trcRecorder.h."
        },
        {
          name: "xTraceInitialize()",
          short: "Init structs before clocks/RTOS",
          realWorld: "Your MCU boots with HSI clock, initializes FreeRTOS static objects early, and only configures the high-speed PLL + DWT timer later before starting the scheduler.",
          lang: "C",
          code: "int main(void) {\n    HAL_Init();\n    xTraceInitialize();          // Safe BEFORE SystemClock_Config()!\n\n    SystemClock_Config();        // Setup 168 MHz PLL & DWT/SysTick\n    xQueue = xQueueCreate(8, 4); // Early RTOS calls are safely tracked\n\n    xTraceEnable(TRC_START);     // Now timestamps are valid -> start!\n    vTaskStartScheduler();\n}",
          pitfall: "Do NOT call xTraceEnable() before your timestamp hardware clock is configured, or timestamps will be wrong."
        },
        {
          name: "xTraceEnable(opt)",
          short: "Start tracing with start option",
          realWorld: "Selecting whether firmware starts tracing immediately at boot, blocks until Tracealyzer connects, or runs freely until you click 'Start Recording'.",
          lang: "C",
          code: "// Option A: Snapshot or self-started streaming\nxTraceEnable(TRC_START);\n\n// Option B: Streaming from boot (blocks until GUI clicks Start)\nxTraceEnable(TRC_START_AWAIT_HOST);\n\n// Option C: Streaming on demand (non-blocking, spawns TzCtrl task)\nxTraceEnable(TRC_START_FROM_HOST);",
          pitfall: "Never call xTraceEnable() after creating tasks/queues unless xTraceInitialize() was already called first."
        },
        {
          name: "TRC_START",
          short: "Start immediately (snapshot/stream)",
          realWorld: "Capturing a startup race condition during the first 50 ms of FreeRTOS boot into RAM RingBuffer, then halting with a debugger to inspect it.",
          lang: "C",
          code: "int main(void) {\n    SystemClock_Config(); // Clocks ready\n    xTraceEnable(TRC_START);\n\n    xTaskCreate(vInitTask, \"Init\", 256, NULL, 3, NULL);\n    vTaskStartScheduler();\n}",
          pitfall: "With streaming ports that require a live PC connection (like Jlink_RTT without internal buffering), TRC_START_AWAIT_HOST or TRC_START_FROM_HOST is safer."
        },
        {
          name: "TRC_START_AWAIT_HOST",
          short: "Block boot until GUI hits Start",
          realWorld: "You want to stream every single RTOS startup event over J-Link RTT starting from main() without missing the first 100 ms.",
          lang: "C",
          code: "int main(void) {\n    SystemClock_Config();\n    // Blocks in a wait loop until Tracealyzer -> Trace -> Start Recording\n    xTraceEnable(TRC_START_AWAIT_HOST);\n\n    create_all_tasks_and_queues();\n    vTaskStartScheduler();\n}",
          pitfall: "Your firmware will appear 'frozen' at boot until you click Start Recording in Tracealyzer—don't ship production builds with TRC_START_AWAIT_HOST!"
        },
        {
          name: "TRC_START_FROM_HOST",
          short: "Non-blocking; wait for GUI cmd",
          realWorld: "A field-test device runs normally 24/7; whenever an engineer plugs in J-Link and opens Tracealyzer Live Stream, tracing starts dynamically.",
          lang: "C",
          code: "int main(void) {\n    SystemClock_Config();\n    // Initializes recorder & creates TzCtrl task to listen for host Start/Stop\n    xTraceEnable(TRC_START_FROM_HOST);\n\n    xTaskCreate(vAppTask, \"App\", 512, NULL, 2, NULL);\n    vTaskStartScheduler();\n}",
          pitfall: "Ensure TRC_CFG_CTRL_TASK_PRIORITY and stack size allow TzCtrl to run periodically when host commands arrive."
        },
        {
          name: "xTraceDisable()",
          short: "Stop recording trace events",
          realWorld: "Freeze the RingBuffer the instant a fault handler or watchdog threshold fires so earlier events are not overwritten before you read the snapshot.",
          lang: "C",
          code: "void vOnMotorOvercurrentFault(void) {\n    xTracePrint(xFaultCh, \"OVERCURRENT! Freezing trace\");\n    xTraceDisable();  // Preserves exact pre-fault history in RingBuffer\n    enter_safe_state();\n}",
          pitfall: "Always log your final fault user-event BEFORE calling xTraceDisable()."
        },
        {
          name: "xTraceIsRecorderEnabled()",
          short: "Query active recording state",
          realWorld: "Avoid running expensive debug-only diagnostic formatting when Tracealyzer streaming isn't actively recording.",
          lang: "C",
          code: "if (xTraceIsRecorderEnabled()) {\n    uint32_t crc = compute_debug_packet_crc(rx_buf, len);\n    xTracePrintF(xNetCh, \"RX len=%u crc=%08X\",\n                 (TraceUnsignedBaseType_t)len,\n                 (TraceUnsignedBaseType_t)crc);\n}",
          pitfall: "Check xTraceIsRecorderEnabled() around expensive diagnostics, not around normal fast xTracePrint calls (which already check internally)."
        },
        {
          name: "xTraceTzCtrl()",
          short: "Periodic control/transfer hook",
          realWorld: "In a BareMetal superloop (no RTOS scheduler), you manually pump TzCtrl every loop tick to flush streamed events and run stack/task checks.",
          lang: "C",
          code: "int main(void) {\n    board_init();\n    xTraceEnable(TRC_START_FROM_HOST);\n    while (1) {\n        run_state_machine();\n        xTraceTzCtrl(); // Pumps stream commands/transfers in BareMetal\n    }\n}",
          pitfall: "In FreeRTOS/Zephyr, TraceRecorder automatically spawns the TzCtrl task—you only call xTraceTzCtrl() manually in BareMetal or custom ports."
        },
        {
          name: "xTraceSetBuffer(px)",
          short: "Supply custom RAM trace buffer",
          realWorld: "Place the 32 KB snapshot trace buffer in external SDRAM or non-cached DMA-safe CCM/DTCM SRAM instead of regular .bss.",
          lang: "C",
          code: "// In trcConfig.h:\n// #define TRC_CFG_RECORDER_BUFFER_ALLOCATION TRC_RECORDER_BUFFER_ALLOCATION_CUSTOM\n\n__attribute__((section(\".sdram_nocache\")))\nstatic TraceRecorderData_t xMyTraceBuffer;\n\nint main(void) {\n    xTraceSetBuffer(&xMyTraceBuffer);\n    xTraceEnable(TRC_START);\n}",
          pitfall: "Call xTraceSetBuffer() BEFORE xTraceInitialize() or xTraceEnable()."
        }
      ]
    },
    {
      title: "TASKS, ISRS & OBJECT NAMING",
      group: "target",
      items: [
        {
          name: "xTraceTaskInstanceFinishedNow()",
          short: "Split task instance immediately",
          realWorld: "A high-priority Modbus polling task processes frames continuously without calling vTaskDelay when back-to-back requests arrive. Without this call, 500 frames merge into 1 giant instance.",
          lang: "C",
          code: "void vModbusTask(void *pv) {\n    for (;;) {\n        process_one_modbus_frame();\n        xTraceTaskInstanceFinishedNow(); // Splits Tracealyzer instance per frame!\n        if (no_more_frames()) {\n            ulTaskNotifyTake(pdTRUE, portMAX_DELAY);\n        }\n    }\n}",
          pitfall: "Call at the logical end of one work item so Actor Statistics Report gives true per-frame Execution/Response times."
        },
        {
          name: "xTraceTaskInstanceFinishedNext()",
          short: "Split on next kernel call",
          realWorld: "Your task ends its cycle with a non-blocking queue send or custom cleanup call before looping back, and you want that upcoming kernel call to end the instance.",
          lang: "C",
          code: "void vWorkerTask(void *pv) {\n    for (;;) {\n        wait_for_job();\n        do_work();\n        xTraceTaskInstanceFinishedNext();\n        xQueueSend(xDoneQueue, &result, 0); // Marks instance finish!\n    }\n}",
          pitfall: "If no kernel call executes before the next loop, use xTraceTaskInstanceFinishedNow() instead."
        },
        {
          name: "xTraceISRRegister(n, p, &h)",
          short: "Register named ISR handle",
          realWorld: "Give your CAN RX and TIM2 PWM interrupts readable names and priorities so they appear as distinct colored lanes in Trace View.",
          lang: "C",
          code: "TraceISRHandle_t xCanIsrHandle = 0;\n\nvoid app_trace_init(void) {\n    xTraceISRRegister(\"CAN1_RX0_IRQ\", 5, &xCanIsrHandle);\n}",
          pitfall: "Ensure TRC_CFG_ENTRY_SLOTS is large enough for all tasks + objects + registered ISRs + strings."
        },
        {
          name: "xTraceISRBegin(h)",
          short: "Mark interrupt handler entry",
          realWorld: "Measure how long your SPI DMA completion interrupt takes and verify it isn't starving your motor PID task.",
          lang: "C",
          code: "void SPI1_DMA_IRQHandler(void) {\n    xTraceISRBegin(xSpiDmaIsrHandle);\n\n    BaseType_t xWoken = pdFALSE;\n    HAL_DMA_IRQHandler(&hdma_spi1_rx);\n    vTaskNotifyGiveFromISR(xSpiTaskHandle, &xWoken);\n\n    xTraceISREnd(xWoken);\n    portYIELD_FROM_ISR(xWoken);\n}",
          pitfall: "Do NOT instrument SysTick_Handler (1 kHz tick) with xTraceISRBegin/End—it adds needless clutter and overhead."
        },
        {
          name: "xTraceISREnd(sw)",
          short: "Mark ISR exit (1=task switch)",
          realWorld: "Accurately tell Tracealyzer whether the ISR returns to the interrupted task (0) or triggers a PendSV context switch to a higher-priority task (1).",
          lang: "C",
          code: "BaseType_t xHigherPriorityTaskWoken = pdFALSE;\nxQueueSendFromISR(xRxQueue, &byte, &xHigherPriorityTaskWoken);\n\n// Pass xHigherPriorityTaskWoken so Tracealyzer predicts the context switch!\nxTraceISREnd(xHigherPriorityTaskWoken);\nportYIELD_FROM_ISR(xHigherPriorityTaskWoken);",
          pitfall: "Call xTraceISREnd() BEFORE portYIELD_FROM_ISR() and ensure every xTraceISRBegin() has a matching xTraceISREnd() on all return paths."
        },
        {
          name: "vTraceSetQueueName(q, n)",
          short: "Name a FreeRTOS queue",
          realWorld: "Instead of seeing 'QueueSend to 0x20001A40' in Trace View and Communication Flow, you see 'QueueSend to CmdQueue'.",
          lang: "C (FreeRTOS)",
          code: "QueueHandle_t xCmdQueue = xQueueCreate(16, sizeof(cmd_t));\nvTraceSetQueueName(xCmdQueue, \"CmdQueue\");",
          pitfall: "Call immediately after xQueueCreate() (before tasks start sending/receiving on it)."
        },
        {
          name: "vTraceSetSemaphoreName(s, n)",
          short: "Name a FreeRTOS semaphore",
          realWorld: "Identify which binary semaphore unblocked your ADC processing task in Selection Details ('Triggered By').",
          lang: "C (FreeRTOS)",
          code: "SemaphoreHandle_t xAdcDoneSem = xSemaphoreCreateBinary();\nvTraceSetSemaphoreName(xAdcDoneSem, \"AdcDoneSem\");",
          pitfall: "Works for both Binary and Counting semaphores in FreeRTOS."
        },
        {
          name: "vTraceSetMutexName(m, n)",
          short: "Name a FreeRTOS mutex",
          realWorld: "Essential when debugging SPI bus contention between DisplayTask and FlashLogTask in Object History.",
          lang: "C (FreeRTOS)",
          code: "SemaphoreHandle_t xSpiBusMutex = xSemaphoreCreateMutex();\nvTraceSetMutexName(xSpiBusMutex, \"SpiBusMutex\");",
          pitfall: "Remember to also check Views -> Priority Changes when debugging mutex priority inheritance."
        },
        {
          name: "vTraceSetEventGroupName(e, n)",
          short: "Name an event group",
          realWorld: "Track system boot flags (WiFi_Up | MQTT_Up | NTP_Synced) cleanly inside Event Log and Object History.",
          lang: "C (FreeRTOS)",
          code: "// Requires #define TRC_CFG_INCLUDE_EVENT_GROUP_EVENTS 1 in trcKernelPortConfig.h\nEventGroupHandle_t xNetEvents = xEventGroupCreate();\nvTraceSetEventGroupName(xNetEvents, \"NetFlags\");",
          pitfall: "Default TRC_CFG_INCLUDE_EVENT_GROUP_EVENTS is 0—remember to set it to 1 in trcKernelPortConfig.h!"
        },
        {
          name: "vTraceSetStreamBufferName(b, n)",
          short: "Name stream/message buffer",
          realWorld: "Monitor UART/BLE ring stream buffers and audio DMA message buffers in Object Utilization.",
          lang: "C (FreeRTOS)",
          code: "// Requires #define TRC_CFG_INCLUDE_STREAM_BUFFER_EVENTS 1\nStreamBufferHandle_t xUartRxStream = xStreamBufferCreate(512, 1);\nvTraceSetStreamBufferName(xUartRxStream, \"UartRxStream\");\n\nMessageBufferHandle_t xBleMsgBuf = xMessageBufferCreate(256);\nvTraceSetMessageBufferName(xBleMsgBuf, \"BleMsgBuf\");",
          pitfall: "Disabled by default (TRC_CFG_INCLUDE_STREAM_BUFFER_EVENTS = 0) unless you use FreeRTOS v10+ stream_buffer.c."
        }
      ]
    },
    {
      title: "USER EVENTS & COMPACT PRINT",
      group: "target",
      items: [
        {
          name: "xTraceStringRegister(s, &h)",
          short: "Register channel or format string",
          realWorld: "Organize debug logs into filterable channels ('CAN', 'Motor', 'Power') so you can toggle them individually in Tracealyzer's Filter panel.",
          lang: "C",
          code: "static TraceStringHandle_t xCanCh = 0;\nstatic TraceStringHandle_t xMotorCh = 0;\n\nvoid log_init(void) {\n    xTraceStringRegister(\"CAN\", &xCanCh);\n    xTraceStringRegister(\"Motor\", &xMotorCh);\n}",
          pitfall: "Register channels once at startup rather than calling xTraceStringRegister() inside tight loops."
        },
        {
          name: "xTracePrint(ch, msg)",
          short: "Fast static text (~100x > UART)",
          realWorld: "Drop microsecond-fast state markers inside timing-sensitive code where UART printf would break USB/BLE/motor timing.",
          lang: "C",
          code: "xTracePrint(xCanCh, \"BusOff Recovery Started\");",
          pitfall: "Truncated to TRC_CFG_ENTRY_SYMBOL_MAX_LENGTH if string is registered; for dynamic numbers use xTracePrintF."
        },
        {
          name: "xTracePrintF(ch, fmt, ...)",
          short: "Host-formatted printf (<=5 args)",
          realWorld: "Stream live PID error & PWM duty cycle every 1 ms and plot them as waveforms in User Events Signal Plot.",
          lang: "C",
          code: "// Host PC formats the string—target only copies raw words!\n// Supported: %d, %u, %X, %x, %s (up to 5 args, max 52B on 32-bit)\nxTracePrintF(xMotorCh, \"rpm=%d pwm=%u err=%d\",\n             (TraceBaseType_t)rpm,\n             (TraceUnsignedBaseType_t)pwm,\n             (TraceBaseType_t)err);",
          pitfall: "ALWAYS cast integer arguments to TraceBaseType_t or TraceUnsignedBaseType_t, and pass %s arguments as TraceStringHandle_t (NOT char*)!"
        },
        {
          name: "xTracePrintF0..4(ch, hf, ...)",
          short: "Fastest fixed-argument logging",
          realWorld: "Log inside a 20 kHz motor control ISR where even scanning a format string is too slow.",
          lang: "C",
          code: "static TraceStringHandle_t xCh, xFmt;\nxTraceStringRegister(\"FastPID\", &xCh);\nxTraceStringRegister(\"iq=%d id=%d\", &xFmt);\n\n// In 20 kHz ISR (stores only handles + 2 integers!):\nxTracePrintF2(xCh, xFmt, (TraceBaseType_t)iq, (TraceBaseType_t)id);",
          pitfall: "Both channel and format string must be registered with xTraceStringRegister() beforehand."
        },
        {
          name: "xTracePrintCompactF0..4(...)",
          short: "Minimal RAM; strings from ELF",
          realWorld: "You have tight RAM (small Entry Table) and dozens of debug messages—only string pointers are logged and Tracealyzer reads the text directly from your compiled .elf file.",
          lang: "C",
          code: "// Register ELF once at init:\nxTraceDependencyRegister(\"firmware.elf\", TRC_DEPENDENCY_TYPE_ELF);\n\n// Anywhere in code (zero Entry Table slots used!):\nxTracePrintCompactF1(\"Sensor\", \"temp_mC=%d\", (TraceBaseType_t)temp_mC);",
          pitfall: "You MUST configure/load the matching .elf file in Tracealyzer (Project Settings / Dependency) or you will only see raw hex addresses."
        },
        {
          name: "xTraceConsoleChannelPrintF()",
          short: "Drop-in printf on console channel",
          realWorld: "Redirect an existing codebase's LOG_INFO(...) macro from slow UART to Tracealyzer in one line.",
          lang: "C",
          code: "// Replace: #define APP_LOG(fmt, ...) printf(fmt, ##__VA_ARGS__)\n#define APP_LOG(fmt, ...) xTraceConsoleChannelPrintF(fmt, ##__VA_ARGS__)\n\nAPP_LOG(\"Battery=%u mV\", (TraceUnsignedBaseType_t)vbat_mv);",
          pitfall: "Same formatting rules as xTracePrintF apply (%d, %u, %X, %x, %s; max 5 args; no %f floats—scale to mV/fixed-point!)."
        }
      ]
    },
    {
      title: "INTERVALS, FSMS & RUNNABLES",
      group: "target",
      items: [
        {
          name: "xTraceIntervalChannelSetCreate()",
          short: "Create custom interval group",
          realWorld: "Group all SPI/I2C DMA transfer timers into one 'Peripheral DMA' folder in Tracealyzer's Intervals view.",
          lang: "C",
          code: "static TraceIntervalChannelSetHandle_t xDmaSet;\nxTraceIntervalChannelSetCreate(\"PeripheralDMA\", &xDmaSet);",
          pitfall: "Create sets and channels once during startup initialization."
        },
        {
          name: "xTraceIntervalChannelCreate()",
          short: "Create channel inside set",
          realWorld: "Define separate timing channels for 'SPI1_TX' and 'I2C2_RX' inside your 'PeripheralDMA' set.",
          lang: "C",
          code: "static TraceIntervalChannelHandle_t xSpiTxCh;\nxTraceIntervalChannelCreate(\"SPI1_TX\", xDmaSet, &xSpiTxCh);",
          pitfall: "Channel names must fit within TRC_CFG_ENTRY_SYMBOL_MAX_LENGTH."
        },
        {
          name: "xTraceIntervalStart() / Stop()",
          short: "Time custom code spans/events",
          realWorld: "Measure the exact hardware + software latency from starting an async flash sector erase in a task until its completion ISR fires.",
          lang: "C",
          code: "static TraceIntervalInstanceHandle_t xEraseInst;\n\n// In Task when starting async SPI flash erase:\nxTraceIntervalStart(xFlashEraseCh, (TraceUnsignedBaseType_t)sector_id, &xEraseInst);\n\n// Later in DMA/Flash-Done ISR:\nxTraceIntervalStop(xFlashEraseCh, xEraseInst);",
          pitfall: "Save the returned xEraseInst handle if multiple overlapping intervals can be active at once."
        },
        {
          name: "xTraceStateMachineCreate()",
          short: "Create finite state machine",
          realWorld: "Visualize your BLE connection state machine (Advertising -> Connected -> Encrypted -> Disconnected) directly on the RTOS timeline.",
          lang: "C",
          code: "static TraceStateMachineHandle_t xBleFsm;\nxTraceStateMachineCreate(\"BLE_Link\", &xBleFsm);",
          pitfall: "Then add an Interval Field in Trace View (View -> Add Field -> Interval field) or open Views -> State Machine Graph."
        },
        {
          name: "xTraceStateMachineStateCreate()",
          short: "Register named FSM state",
          realWorld: "Define human-readable states for your power-management FSM so Tracealyzer renders colored blocks for each state.",
          lang: "C",
          code: "static TraceStateMachineStateHandle_t xStAdv, xStConn, xStErr;\nxTraceStateMachineStateCreate(xBleFsm, \"Advertising\", &xStAdv);\nxTraceStateMachineStateCreate(xBleFsm, \"Connected\",   &xStConn);\nxTraceStateMachineStateCreate(xBleFsm, \"LinkError\",   &xStErr);",
          pitfall: "Register all states at startup before calling xTraceStateMachineSetState()."
        },
        {
          name: "xTraceStateMachineSetState()",
          short: "Log state transition timestamp",
          realWorld: "Record every transition in your protocol handler to prove how long the system stayed in each state.",
          lang: "C",
          code: "void on_ble_connected(void) {\n    xTraceStateMachineSetState(xBleFsm, xStConn);\n}",
          pitfall: "Open Views -> State Machine Graph to automatically inspect all observed transitions and spot illegal jumps."
        },
        {
          name: "xTraceRunnableRegister()",
          short: "Register C-function runnable",
          realWorld: "Profile 50 modular C components (AUTOSAR-style runnables or superloop handlers) without running out of Entry Table slots.",
          lang: "C",
          code: "static TraceRunnableHandle_t xPidRunnable = 0;\n\n// Uses handle address so Entry Table slots aren't consumed:\nxTraceRunnableRegister(\"PID_Step\",\n    TRC_RUNNABLE_REGISTER_METHOD_USE_HANDLE_ADDRESS,\n    &xPidRunnable);",
          pitfall: "For TRC_RUNNABLE_REGISTER_METHOD_USE_HANDLE_ADDRESS, ensure the handle variable is static/global (unique address)."
        },
        {
          name: "xTraceRunnableStart() / Stop()",
          short: "Measure runnable CPU & wait",
          realWorld: "See exact Execution Time and preemption inside individual functions running inside a single shared RTOS task or BareMetal loop.",
          lang: "C",
          code: "void vControlTask(void *pv) {\n    for (;;) {\n        xTraceRunnableStart(xPidRunnable);\n        compute_pid();\n        xTraceRunnableStop();\n        vTaskDelay(1);\n    }\n}",
          pitfall: "Always match every Start with a Stop (avoid early return statements bypassing xTraceRunnableStop())."
        },
        {
          name: "xTraceCounterCreate() / Set()",
          short: "Log bounded numeric counter",
          realWorld: "Track active BLE packet buffers or free pool items and trigger a callback if usage exceeds safe bounds.",
          lang: "C",
          code: "static TraceCounterHandle_t xPoolCnt;\nxTraceCounterCreate(\"PktPool\", 0, 0, 32, &xPoolCnt);\n\n// When allocating/freeing:\nxTraceCounterAdd(xPoolCnt, 1);\nxTraceCounterSet(xPoolCnt, current_used);",
          pitfall: "Register a limit callback with xTraceCounterSetCallback() if you want runtime alerts when limits are crossed."
        },
        {
          name: "xTraceDependencyRegister()",
          short: "Link .elf for compact strings",
          realWorld: "Record the exact firmware ELF filename inside the trace header so Tracealyzer resolves xTracePrintCompactF* strings automatically.",
          lang: "C",
          code: "xTraceEnable(TRC_START);\nxTraceDependencyRegister(\"build/motor_ctrl.elf\", TRC_DEPENDENCY_TYPE_ELF);",
          pitfall: "Make sure the .elf on your PC matches the exact binary flashed to the MCU."
        }
      ]
    },
    {
      title: "CONFIG KEYS & STREAM PORTS",
      group: "target",
      items: [
        {
          name: "TRC_CFG_HARDWARE_PORT",
          short: "Timestamp source (DWT/SysTick)",
          realWorld: "Configure microsecond-accurate DWT cycle counter timestamps on STM32 Cortex-M4/M7, or SysTick on Cortex-M0+.",
          lang: "C (trcConfig.h)",
          code: "#include \"stm32f4xx.h\" // Required for ARM CMSIS CoreDebug/DWT registers\n#define TRC_CFG_HARDWARE_PORT TRC_HARDWARE_PORT_ARM_Cortex_M\n\n// Uncomment if your Cortex-M3/M4 lacks DWT cycle counter:\n// #define TRC_CFG_ARM_CM_USE_SYSTICK",
          pitfall: "Remember to remove the template #error line at the top of trcConfig.h and include your MCU's CMSIS header!"
        },
        {
          name: "TRC_CFG_FREERTOS_VERSION",
          short: "Match target FreeRTOS version",
          realWorld: "Ensure TraceRecorder hooks align with your exact FreeRTOS kernel structs (e.g., FreeRTOS v11.1.0 or v10.5.1).",
          lang: "C (trcKernelPortConfig.h)",
          code: "#define TRC_CFG_FREERTOS_VERSION TRC_FREERTOS_VERSION_11_1_0",
          pitfall: "Using the wrong FreeRTOS version macro causes compile errors or misaligned task control block reads."
        },
        {
          name: "TRC_CFG_SCHEDULING_ONLY",
          short: "1 = context switches only",
          realWorld: "You have only 4 KB RAM for snapshot tracing and just want to see CPU load and task switching over a longer window.",
          lang: "C (trcConfig.h)",
          code: "#define TRC_CFG_SCHEDULING_ONLY 1  // Skips queue/semaphore/heap calls",
          pitfall: "When set to 1, Communication Flow, Object History, and Memory Heap views will be empty."
        },
        {
          name: "TRC_CFG_INCLUDE_READY_EVENTS",
          short: "1 = needed for Response Time",
          realWorld: "Measure how long a low-priority task sat waiting in the Ready queue before the scheduler finally gave it CPU time.",
          lang: "C (trcConfig.h)",
          code: "#define TRC_CFG_INCLUDE_READY_EVENTS 1",
          pitfall: "Setting this to 0 saves RAM/bandwidth, but disables accurate Response Time and Ready-queue wait measurements."
        },
        {
          name: "TRC_CFG_INCLUDE_MEMMANG_EVENTS",
          short: "1 = trace malloc/free heap",
          realWorld: "Catch a slow memory leak in a JSON parser running on FreeRTOS heap_4.",
          lang: "C (trcConfig.h)",
          code: "#define TRC_CFG_INCLUDE_MEMMANG_EVENTS 1",
          pitfall: "Only traces RTOS heap calls (pvPortMalloc/vPortFree) unless standard libc malloc is also wrapped."
        },
        {
          name: "TRC_CFG_ENABLE_STACK_MONITOR",
          short: "1 = periodic free stack scan",
          realWorld: "Monitor every task's unused stack margin during a 30-minute stress test to prevent silent stack corruption.",
          lang: "C (trcConfig.h)",
          code: "#define TRC_CFG_ENABLE_STACK_MONITOR     1\n#define TRC_CFG_STACK_MONITOR_MAX_TASKS  16\n#define TRC_CFG_STACK_MONITOR_MAX_REPORTS 2  // Tasks scanned per TzCtrl tick",
          pitfall: "In Snapshot mode, enabling this spawns the TzCtrl task; keep TRC_CFG_CTRL_TASK_PRIORITY low (e.g., 1)."
        },
        {
          name: "TRC_CFG_ENABLE_TASK_MONITOR",
          short: "1 = runtime CPU load watchdog",
          realWorld: "Detect in-field task starvation or runaway 100% CPU loops and trigger a Percepio Detect alert callback.",
          lang: "C (trcConfig.h)",
          code: "#define TRC_CFG_ENABLE_TASK_MONITOR     1\n#define TRC_CFG_TASK_MONITOR_MAX_TASKS  16\n\n// In app init:\nxTraceTaskMonitorSetCallback(on_cpu_anomaly);\nxTraceTaskMonitorRegister(xMotorTask, 5, 45); // Expect 5%..45% CPU",
          pitfall: "Requires Thread Local Storage support in the kernel port (TRC_KERNEL_PORT_SUPPORTS_TLS == 1)."
        },
        {
          name: "TRC_CFG_ENTRY_SLOTS",
          short: "Max object/symbol slots (def 50)",
          realWorld: "A complex IoT firmware creates 35 tasks/queues/mutexes plus 30 user-event strings—exceeding the default 50 slots.",
          lang: "C (trcConfig.h)",
          code: "#define TRC_CFG_ENTRY_SLOTS             96\n#define TRC_CFG_ENTRY_SYMBOL_MAX_LENGTH 28",
          pitfall: "If too small, Trace Warnings will alert you that some tasks or objects lost their names."
        },
        {
          name: "RingBuffer",
          short: "Snapshot circular RAM port",
          realWorld: "Debug a Cortex-M board using only an ST-Link or J-Link without live streaming; capture the last 200 ms before a breakpoint.",
          lang: "Workflow (Snapshot)",
          code: "// 1. Add streamports/RingBuffer to your project include/source paths\n// 2. In firmware: xTraceEnable(TRC_START);\n// 3. Reproduce bug & halt CPU in debugger\n// 4. In Tracealyzer: Trace -> Snapshot -> Read Snapshot (J-Link/GDB)",
          pitfall: "Ensure the RingBuffer size in trcSnapshotConfig.h / trcStreamingPortConfig.h fits your available SRAM."
        },
        {
          name: "Jlink_RTT / STM32_USB_CDC",
          short: "High-speed probe/USB streaming",
          realWorld: "Stream 50,000+ events/sec continuously over SEGGER J-Link RTT or STM32 USB FS/HS without dropping a single event.",
          lang: "Workflow (Streaming)",
          code: "// 1. Add streamports/Jlink_RTT (or STM32_USB_CDC) to build\n// 2. Call xTraceEnable(TRC_START_FROM_HOST);\n// 3. In Tracealyzer: File -> Settings -> PSF Settings -> select J-Link RTT\n// 4. Click Trace -> Live Stream -> Start Session",
          pitfall: "For Jlink_RTT, verify J-Link SWD clock speed (>= 4000 kHz) and RTT buffer size if Dropped Events > 0."
        },
        {
          name: "TCPIP / UDP / ARM_ITM / File",
          short: "Socket, SWO, or SD file ports",
          realWorld: "Stream from FreeRTOS Windows Simulator via TCPIP_Win32, or save flight-recorder traces to an SD card using the File streamport.",
          lang: "Workflow (Stream Ports)",
          code: "// PC Simulator: use streamports/TCPIP_Win32 (connects to localhost)\n// Networked MCU: use streamports/TCPIP or UDP\n// Single-wire SWO: use streamports/ARM_ITM\n// Autonomous logging: use streamports/File -> open .psf later in GUI",
          pitfall: "For buffered ports like TCPIP, tune TRC_CFG_CTRL_TASK_PRIORITY high enough to drain buffers before overflow."
        }
      ]
    },
    {
      title: "TIMELINE & LOG VIEWS",
      group: "views",
      items: [
        {
          name: "Trace View",
          short: "Main vertical/horizontal timeline",
          realWorld: "Inspect exact microsecond causality: see the ADC ISR wake SensorTask, which sends to CmdQueue, which wakes MotorTask.",
          lang: "Tracealyzer UI",
          code: "// Navigation essentials in Trace View:\n// - Left-click fragment/event -> highlights & updates Selection Details\n// - Click Event A, then Shift+Click Event B -> measures elapsed time\n// - Ctrl + Mouse Wheel -> zoom in/out; Shift + Wheel -> pan horizontally\n// - View -> Orientation -> Vertical (best for labels) or Horizontal",
          pitfall: "When zoomed far out, packed labels hide behind gray 'Event Hotspots' squares—zoom in to reveal them."
        },
        {
          name: "Gantt Preset (G)",
          short: "One lane per task & ISR",
          realWorld: "Spot at a glance whether a 10 ms periodic task actually runs every 10 ms or occasionally skips a beat.",
          lang: "Tracealyzer UI",
          code: "// Press 'G' while Trace View has focus\n// Tip: Enable View -> Hide Inactive Actors when you have 20+ tasks\n// so idle lanes collapse into thin lines.",
          pitfall: "Gantt can get wide with many tasks; use 'Hide Inactive Actors' or Filter to focus on relevant tasks."
        },
        {
          name: "Merged Preset (M)",
          short: "Single column, preemption indents",
          realWorld: "Immediately see which high-priority task or ISR interrupted your low-priority task (indented sideways to the right).",
          lang: "Tracealyzer UI",
          code: "// Press 'M' while Trace View has focus\n// Reading indents: Leftmost = lowest active level; each preemption\n// shifts right like a call stack over time.",
          pitfall: "Merged preset uses calculated trace data, so it is available after stopping live streaming (not during live mode)."
        },
        {
          name: "Split Preset (S)",
          short: "Tasks & ISRs in two columns",
          realWorld: "Your system has frequent DMA interrupts that clutter Merged view—Split separates Tasks (left) from ISRs (right).",
          lang: "Tracealyzer UI",
          code: "// Press 'S' while Trace View has focus\n// Keeps task preemption indents clean while isolating ISR bursts.",
          pitfall: "Like Merged, Split preset requires a completed/stopped trace."
        },
        {
          name: "Flat / Intervals Preset",
          short: "1 col/core or Intervals only",
          realWorld: "Use Flat on a dual-core ESP32/RP2040 to see Core0 vs Core1 side-by-side; use Intervals Preset as a pure software logic analyzer.",
          lang: "Tracealyzer UI",
          code: "// View -> View Presets -> Flat Preset (or Intervals Preset)\n// Custom layout? View -> View Presets -> Save Preset",
          pitfall: "Intervals Preset is only enabled after at least one Interval or State Machine dataset is active."
        },
        {
          name: "Dynamic Legend (L)",
          short: "Clickable headers (L=next, R=prev)",
          realWorld: "A watchdog task runs only once every 5 seconds—click its name at the top of the lane to jump straight to each execution.",
          lang: "Tracealyzer UI",
          code: "// Press 'L' to toggle Dynamic Legend vs Background Legend\n// Left-click an actor name  -> jump to NEXT instance\n// Right-click an actor name -> jump to PREVIOUS instance",
          pitfall: "Background Legend frees extra screen height on small laptops if you don't need clickable headers."
        },
        {
          name: "Event Log",
          short: "Filterable text log + export",
          realWorld: "Export a chronological CSV/text log of every RTOS API call and error event to attach to a Jira bug ticket.",
          lang: "Tracealyzer UI",
          code: "// Views -> Event Log\n// 1. Type in the filter box (e.g., 'Timeout' or 'CmdQueue')\n// 2. Click any row -> Trace View immediately jumps to that timestamp\n// 3. Export text log via the view's File/Export button",
          pitfall: "If Event Log seems too noisy, disable 'OS Tick' or 'Actor Ready' in the Filter tool."
        },
        {
          name: "User Event Log",
          short: "Dedicated table of xTracePrint*",
          realWorld: "Read all your firmware debug logs cleanly in one console-like table without RTOS scheduling lines in between.",
          lang: "Tracealyzer UI",
          code: "// Views -> User Event Log\n// Combine with Filter -> User Event Channels to isolate e.g. 'CAN' logs.",
          pitfall: "Clicking a log line highlights the exact task fragment in Trace View that printed it!"
        },
        {
          name: "Trace Preview",
          short: "Slice selector for huge traces",
          realWorld: "You recorded a 2 GB overnight soak stream; open Trace Preview to locate the 30-second CPU spike at hour 4 and load only that slice.",
          lang: "Tracealyzer UI",
          code: "// 1. Check 'Disable Live Visualization' in Live Stream for long captures\n// 2. Open the saved large trace -> Trace Preview appears\n// 3. Drag-select the interesting window -> Load Selection",
          pitfall: "Avoid loading multi-hour high-rate traces in full without slicing—use Trace Preview to keep PC RAM fast."
        },
        {
          name: "View Port Overview",
          short: "Synced window map on timeline",
          realWorld: "You have 4 docked charts and lost track of which View Port is showing which 100 ms window.",
          lang: "Tracealyzer UI",
          code: "// Views -> View Port Overview\n// Shows Details, Overview, and Custom View Ports and every view linked to each.",
          pitfall: "Great sanity-check when two synchronized views seem out of sync (one was switched to Unsynchronized)."
        }
      ]
    },
    {
      title: "PERFORMANCE & TIMING GRAPHS",
      group: "views",
      items: [
        {
          name: "CPU Load Graph",
          short: "Total & per-actor CPU % over time",
          realWorld: "Verify your system stays under 65% CPU load during peak WiFi TLS handshake + sensor sampling.",
          lang: "Tracealyzer UI",
          code: "// Views -> CPU Load Graph\n// - Drag-select any spike with left mouse -> right-click -> Zoom in Trace View\n// - Click actors in the right legend to isolate heavy consumers\n// - Adjust slice resolution via View menu",
          pitfall: "Idle task is excluded by default so the graph reflects real workload."
        },
        {
          name: "Actor Instance Graphs",
          short: "Scatter plot of Exec/Resp/Wait/Frag",
          realWorld: "10,000 loop iterations run in 200 us, except 3 outliers took 4.5 ms—spot the 3 dots instantly and click them.",
          lang: "Tracealyzer UI",
          code: "// Views -> Actor Instance Graphs\n// 1. Pick metric in top dropdown (Execution Time, Response Time, Wait Time,\n//    Response Interference, Fragmentation, Startup, Separation, Periodicity)\n// 2. Click any outlier dot -> jumps Trace View to that exact instance!",
          pitfall: "Always check Response Time (not just Execution Time) when hunting missed real-time deadlines."
        },
        {
          name: "Service Call Block Time",
          short: "Duration spent blocked on APIs",
          realWorld: "Spot a task blocked on xQueueSend() for 18 ms because the consumer task stalled on flash write.",
          lang: "Tracealyzer UI",
          code: "// Views -> Service Call Block Time\n// Click highest dot -> jumps to Red blocking label -> press F8 to see Green unblock.",
          pitfall: "Distinguish intentional sleeps (vTaskDelay is white, not plotted as contention) from resource blocks."
        },
        {
          name: "Message Receive Time",
          short: "Queue send-to-receive latency",
          realWorld: "Verify audio or CAN telemetry packets spend < 500 us sitting in the queue before the consumer picks them up.",
          lang: "Tracealyzer UI",
          code: "// Views -> Message Receive Time\n// Rising trend = consumer cannot keep up with producer burst rate.",
          pitfall: "Name your queues with vTraceSetQueueName() so the legend clearly identifies each queue."
        },
        {
          name: "Context Switch Intensity",
          short: "Context switches per time slice",
          realWorld: "Detect 'ping-pong thrashing' where two equal-priority tasks call taskYIELD() or tiny 1-byte queue writes thousands of times/sec.",
          lang: "Tracealyzer UI",
          code: "// Views -> Context Switch Intensity\n// High switch rate with low useful work -> batch messages or raise task granularity.",
          pitfall: "Each context switch costs microseconds of kernel overhead—high intensity wastes CPU invisibly."
        },
        {
          name: "Event Intensity",
          short: "Total event rate per interval",
          realWorld: "Find why streaming RTT suddenly dropped events at t = 12.4 s (a burst of 80,000 events/sec from a noisy interrupt).",
          lang: "Tracealyzer UI",
          code: "// Views -> Event Intensity\n// Look for spikes exceeding your streaming link bandwidth.",
          pitfall: "Use this alongside Live Stream's Dropped Events counter to locate bandwidth bottlenecks."
        },
        {
          name: "Service Call Intensity",
          short: "API calls/slice by call type",
          realWorld: "Discover a driver polling xQueueMessagesWaiting() in a tight loop 50,000 times per second instead of blocking.",
          lang: "Tracealyzer UI",
          code: "// Views -> Service Call Intensity\n// Color-coded by API call—spot tight polling loops immediately.",
          pitfall: "Replacing polling calls with blocking waits cuts both CPU load and trace volume dramatically."
        },
        {
          name: "Priority Changes",
          short: "Explicit & mutex-inherited shifts",
          realWorld: "Confirm FreeRTOS Mutex Priority Inheritance actually boosted LowTask from Prio 1 to Prio 4 while HighTask waited on SpiMutex.",
          lang: "Tracealyzer UI",
          code: "// Views -> Priority Changes\n// Shows both vTaskPrioritySet() and automatic mutex priority inheritance.",
          pitfall: "If you used a Binary Semaphore instead of a Mutex for locking, Priority Inheritance will NOT happen!"
        },
        {
          name: "Actor Migrations",
          short: "SMP core-to-core task hops",
          realWorld: "On dual-core SMP (e.g., ESP32 or Zephyr SMP), see if a heavy DSP task bounces between Core 0 and Core 1, thrashing caches.",
          lang: "Tracealyzer UI",
          code: "// Views -> Actor Migrations (SMP multicore traces only)\n// Consider pinning cache-sensitive tasks to one core if migrations spike.",
          pitfall: "Only populated on SMP multicore traces."
        },
        {
          name: "Instance Sequences",
          short: "Multi-actor activation sequences",
          realWorld: "Compare normal ISR -> TaskA -> TaskB chains against abnormal out-of-order chains.",
          lang: "Tracealyzer UI",
          code: "// Views -> Instance Sequences\n// Visualizes repeating actor-to-actor execution sequence patterns.",
          pitfall: "Works best when Instance Finish Events are cleanly defined per task."
        }
      ]
    },
    {
      title: "IPC, MEMORY, STACK & CUSTOM",
      group: "views",
      items: [
        {
          name: "Communication Flow",
          short: "Task/ISR/Queue/Mutex graph",
          realWorld: "Onboard onto an unfamiliar 20-task firmware repo in 2 minutes by seeing the live dataflow diagram generated from real execution.",
          lang: "Tracealyzer UI",
          code: "// Views -> Communication Flow\n// - Shows Tasks, ISRs, Queues, Semaphores, Mutexes & arrows\n// - Double-click an actor -> opens Actor Overview\n// - Double-click a queue/mutex -> opens Object History",
          pitfall: "Name all queues, semaphores, and mutexes in firmware first for a self-documenting diagram."
        },
        {
          name: "Object History",
          short: "All calls on one kernel object",
          realWorld: "Audit every Take, Give, Block, and Timeout on SpiBusMutex in strict chronological order to solve a deadlock.",
          lang: "Tracealyzer UI",
          code: "// Quickest open: Double-click any queue/semaphore/mutex/heap event\n// in Trace View -> opens Object History filtered to that object.",
          pitfall: "Look for unmatched Takes or Give-from-ISR patterns that starve waiters."
        },
        {
          name: "Object List / Utilization",
          short: "Objects table & queue fill plot",
          realWorld: "Prove your 16-item RxQueue only peaks at 11 items under load (or spot it hitting 16/16 and dropping packets).",
          lang: "Tracealyzer UI",
          code: "// Views -> Object List (sortable inventory of all kernel objects)\n// Views -> Object Utilization (plots queue fill level / count over time)",
          pitfall: "If Object Utilization hits the ceiling flatline, check for errQUEUE_FULL / timeouts in Event Log."
        },
        {
          name: "Actor Overview / Instance",
          short: "Per-actor table & Triggers tree",
          realWorld: "Click a slow task instance and trace backwards through 'Triggered By' to find which event finally woke it up.",
          lang: "Tracealyzer UI",
          code: "// Double-click any task fragment -> opens Instance Details\n// Or double-click an actor in Communication Flow -> Actor Overview",
          pitfall: "'Triggered By' and 'Triggers' links are double-clickable—use them to walk causality chains backward and forward."
        },
        {
          name: "Memory Heap Utilization",
          short: "malloc/free & cumulative heap",
          realWorld: "Prove zero memory leaks during 1,000 connect/disconnect cycles: heap must return to exact baseline.",
          lang: "Tracealyzer UI",
          code: "// Requires #define TRC_CFG_INCLUDE_MEMMANG_EVENTS 1\n// Views -> Memory Heap Utilization\n// - Healthy: sawtooth returning to baseline\n// - Leak: rising floor -> click allocation dots to identify leaking task",
          pitfall: "Double-click a heap event to open Object History for the Heap and list every malloc/free."
        },
        {
          name: "Stack Usage",
          short: "Min remaining stack per task",
          realWorld: "Discover that TLS_Task drops to only 48 bytes of free stack during certificate parsing before it overflows in the field.",
          lang: "C + UI",
          code: "// In trcConfig.h:\n#define TRC_CFG_ENABLE_STACK_MONITOR 1\n\n// In Tracealyzer: Views -> Stack Usage\n// Watch tasks whose remaining free words/bytes approach 0.",
          pitfall: "Scan runs in TzCtrl at low priority; if a task overflows and crashes instantly before TzCtrl runs, raise scan frequency via TRC_CFG_CTRL_TASK_DELAY."
        },
        {
          name: "I/O Plot / I/O Intensity",
          short: "System I/O bytes & throughput",
          realWorld: "Profile read()/write() byte throughput on Embedded Linux or VxWorks file/socket descriptors.",
          lang: "Tracealyzer UI",
          code: "// Views -> I/O Plot  /  Views -> I/O Intensity\n// Displays bytes transferred per I/O Channel object over time.",
          pitfall: "Only populated on platforms with I/O Channel instrumentation (e.g., Linux/LTTng, VxWorks)."
        },
        {
          name: "User Events Signal Plot",
          short: "Plot numeric args + PCRE regex",
          realWorld: "Log raw ADC and PID setpoint strings and inspect them like a multi-channel oscilloscope aligned with task preemptions.",
          lang: "C + Regex",
          code: "// Target C code:\nxTracePrintF(xPidCh, \"sp=%d fb=%d\", (TraceBaseType_t)sp, (TraceBaseType_t)fb);\n\n// Tracealyzer: Views -> User Events Signal Plot -> View -> Signal Setup\n// Regex to extract 'fb' (Result Index 0):\n\\[PID\\].*fb=([+-]?[0-9]+)",
          pitfall: "Basic mode plots only the FIRST numeric argument per channel; use Advanced Signal Setup (PCRE regex) + Signal Tester to split multiple values!"
        },
        {
          name: "Intervals & State Machines",
          short: "Custom rules, Overlap, Inverted",
          realWorld: "Even without modifying firmware, create a Custom Interval from existing 'SPI_Start' to 'SPI_Done' user events and compute its overlap with 'MotorTask'.",
          lang: "Tracealyzer UI",
          code: "// Views -> Intervals and State Machines\n// - Predefined: TCP socket states, task states\n// - Custom Intervals: Start rule -> End rule (click Test -> Save)\n// - Right-click dataset: Statistics Report, Show Timeline, Show Plot,\n//   Create Inverted (B->A gaps), or Compute Overlap (A intersect B)",
          pitfall: "Always click 'Test' in the Custom Interval dialog to verify matches before saving."
        },
        {
          name: "State Machine Graph / Quick Plot",
          short: "FSM diagram & raw event plotter",
          realWorld: "Visualize all observed transitions of your Boot/Network FSM as a directed graph, or Quick Plot a Linux syscall return code.",
          lang: "Tracealyzer UI",
          code: "// FSM Diagram: Views -> State Machine Graph (select active FSM)\n// Raw Event Plot: Right-click any Raw Event in Trace View/Event Log\n//                 -> Add to Quick Plot",
          pitfall: "Quick Plot works directly on Raw Events (like Linux syscalls) without needing User Events."
        }
      ]
    },
    {
      title: "FINDER, TQL, CAPTURE & CLOUD",
      group: "tools",
      items: [
        {
          name: "Selection Details",
          short: "Links: Lowest/Highest/Triggers",
          realWorld: "Click one task fragment and jump straight to its highest-latency run or the exact ISR that triggered it.",
          lang: "Tracealyzer UI",
          code: "// Docked by default (re-open via Views -> Selection Details)\n// Double-click any linked node inside the tree:\n//   Lowest / Highest Exec or Resp | Triggered By | Triggers | Events",
          pitfall: "Use the Previous / Next buttons inside Selection Details to step through instances of the selected actor."
        },
        {
          name: "Filter",
          short: "Toggle actors, objects, channels",
          realWorld: "Declutter a 30-task trace down to just 3 tasks, 1 mutex, and 2 user-event channels.",
          lang: "Tracealyzer UI",
          code: "// Views -> Filter\n// Uncheck noisy tasks (e.g., Idle), OS Tick notices, or unwanted channels.\n// Per-view filter? View menu -> Sync -> Unsynchronized Filter.",
          pitfall: "Trace View also has its own 'Select Actors' in the Scheduling field header—an actor must be enabled in BOTH places to appear."
        },
        {
          name: "Quick Finder (Ctrl+F)",
          short: "Fast search + TQL + Ctrl+G time",
          realWorld: "Jump to timestamp 1.25 s, open any view by typing its name, or find the longest instance of MotorTask in 2 seconds.",
          lang: "TQL / Shortcut",
          code: "// Press Ctrl+F anywhere (or Ctrl+G for timestamp jump):\ntime 1250000\nview CPU Load\nactor MotorTask where exec is max",
          pitfall: "Click the Pin icon to keep Quick Finder open, or 'D' (Detach) to promote the search into Full Finder."
        },
        {
          name: "Full Finder (Ctrl+Shift+F)",
          short: "Exhaustive search; TAB=bounds",
          realWorld: "Find EVERY single occurrence where SensorTask took > 2 ms across a 10-minute trace.",
          lang: "TQL / Shortcut",
          code: "// Press Ctrl+Shift+F -> type query:\nactor SensorTask where resp > 2000\n\n// Pro Tip: Select an actor hit and press TAB to inspect its exact min/max bounds!",
          pitfall: "Event text searches require terms of at least 3 characters."
        },
        {
          name: "TQL: actor ... where",
          short: "exec is max, resp > N, frag > N",
          realWorld: "Find instances that both ran slowly AND suffered high preemption fragmentation.",
          lang: "TQL",
          code: "actor MotorTask where exec is max\nactor MotorTask where resp > 2000\nactor MotorTask where frag > 2 and wait < 10000\n\n// Supported fields: start, ready, end, timestamp, instance, index,\n// execution, response, wait, fragments, period, separation",
          pitfall: "Prefixes can be abbreviated (e.g. 'exec', 'resp', 'frag'), and 'where' stays inactive until the clause syntax is complete."
        },
        {
          name: "TQL: event / time / all",
          short: "where time between A and B",
          realWorld: "Find every 'Timeout' event occurring between 100 ms and 200 ms, or snap the view to the whole trace.",
          lang: "TQL",
          code: "event Timeout where time between 100000 and 200000\nevent Error where time < 1000000\ntime 200000\nstart | end | all | zoom in | zoom out",
          pitfall: "Times in TQL use the currently active View -> Time Format units (default microseconds)."
        },
        {
          name: "Actor Statistics Report",
          short: "Min/Avg/Max + linked histograms",
          realWorld: "Generate a formal timing benchmark report showing CPU %, Execution, Response, Periodicity, and Fragmentation before release.",
          lang: "Tracealyzer UI",
          code: "// Views -> Actor Statistics Report\n// 1. Check 'Show Graphical Diagrams' for distribution histograms\n// 2. Click any Min/Max number or histogram bar -> opens matching instance!\n// 3. File -> Save As, or use 'Data Export' for text/CSV",
          pitfall: "Select an interval in Trace View first if you want statistics for just that test phase instead of the whole trace."
        },
        {
          name: "Bookmark Organizer",
          short: "Save & annotate trace locations",
          realWorld: "Mark 4 key moments ('Boot', 'Spike', 'Mutex Stall', 'Recovery') during a team debugging session.",
          lang: "Tracealyzer UI",
          code: "// Right-click in Trace View -> Add Bookmark\n// Manage / annotate via Views -> Bookmark Organizer\n// Export bookmarks if sharing or using temporary trace files!",
          pitfall: "Bookmarks are stored in an internal directory per trace—export them if you move/rename temporary captures."
        },
        {
          name: "Snapshot / Live Stream",
          short: "J-Link/GDB dump & live stats",
          realWorld: "Read a RAM snapshot from a halted STM32 via SEGGER J-Link or monitor live streaming throughput and Dropped Events.",
          lang: "Tracealyzer UI",
          code: "// Snapshot: Trace -> Snapshot (select J-Link or GDB engine -> Read Snapshot)\n//   Includes Halt, Resume, Reset buttons for J-Link.\n// Live Stream: Trace -> Live Stream (Connect, Start/Stop Session)\n//   Watch 'Dropped Events' (red warning if link saturates).",
          pitfall: "Settings and checkboxes in Live Stream cannot be edited while a session is actively recording."
        },
        {
          name: "API Monitor / DevAlert",
          short: "Eclipse/Atmel API & AWS/Azure",
          realWorld: "Trigger snapshots directly from Eclipse IDE plugin, or pull remote field-crash traces from AWS/Azure DevAlert.",
          lang: "Tracealyzer UI",
          code: "// API Monitor: Views -> API Connection Monitor (status icon bottom-right:\n//   Green = connected, Yellow = connecting, Red = error)\n// DevAlert: Open AWS/Azure Dashboard -> click Latest Trace link to fetch & open",
          pitfall: "Configure cloud credentials in File -> Settings -> AWS/Azure Cloud Settings before using DevAlert."
        },
        {
          name: "Event Interp. / Constants",
          short: "Decode raw blobs & enum flags",
          realWorld: "Map raw binary ThreadX/VxWorks/Linux event blobs into readable formatted User Events and decode hex flags into enum names.",
          lang: "Tracealyzer UI",
          code: "// Trace -> Event Interpretations (for Linux, ThreadX, VxWorks raw blobs)\n//   Choose: User Event Mapping | Time Sync | Instance Split | Raw Event\n// Views -> Constants -> map raw integer values/bitflags to enum names",
          pitfall: "Event Interpretations is shown only for platforms whose trace format uses raw binary blobs."
        },
        {
          name: "Projects / Layouts / Export",
          short: "Board profiles, locks, CSV export",
          realWorld: "Keep separate connection settings for your nRF52 and STM32H7 boards, lock your dual-monitor layout, and export CSVs for Python plots.",
          lang: "Tracealyzer UI",
          code: "// Projects: File -> Project (uncheck 'Reopen last Project' in Global Settings\n//           to pick project on startup)\n// Layouts:  Layout -> Save New Layout | Layout Locked | Remember Layout\n// Export:   Views -> Export Actor Data (CSV/text for Excel/Python)",
          pitfall: "Switching Projects requires restarting Tracealyzer."
        }
      ]
    }
  ],
  recipes: [
    {
      num: "01",
      title: "First 5-Minute Trace Walkthrough",
      goal: "Get comfortable reading a trace using the bundled FreeRTOS demo.",
      steps: [
        "Open FreeRTOS/demo_freertos.psf via File -> Open.",
        "Press G (Gantt) then M (Merged) to compare per-lane vs. preemption-indented views.",
        "Click any colored task fragment and inspect Selection Details (Execution Time, Response Time, Triggers).",
        "Click one event, then Shift+Click a second event to measure exact elapsed microseconds.",
        "Open Views -> CPU Load Graph and drag-select a busy spike to focus Trace View there."
      ]
    },
    {
      num: "02",
      title: "Debug a Missed Task Deadline",
      goal: "Pinpoint why a periodic task ran late.",
      steps: [
        "Open Views -> Actor Statistics Report and check Max Response Time & Fragmentation.",
        "Click the Max Response Time value (or run 'actor MyTask where resp is max' in Ctrl+F).",
        "Check if higher-priority tasks or ISRs preempted it (look left in Gantt or switch to Split 'S').",
        "If a Red blocking label stalled it, click the Red label and press F8 to jump to the Green unblock event and see who held the lock."
      ]
    },
    {
      num: "03",
      title: "Hunt Priority Inversion & Mutex Contention",
      goal: "See tasks waiting on shared mutexes or queues.",
      steps: [
        "Name every mutex/queue at init with vTraceSetMutexName() / vTraceSetQueueName().",
        "Open Views -> Priority Changes to verify priority inheritance boosts and drops.",
        "Look for Red (blocked) and Orange (timeout) labels in Trace View.",
        "Double-click any mutex label to open Object History and trace every Take/Give in order."
      ]
    },
    {
      num: "04",
      title: "Catch Memory Leaks & Near Stack Overflows",
      goal: "Verify heap & stack safety before release.",
      steps: [
        "Set TRC_CFG_INCLUDE_MEMMANG_EVENTS = 1 and TRC_CFG_ENABLE_STACK_MONITOR = 1 in trcConfig.h.",
        "Open Views -> Memory Heap Utilization: an upward-creeping baseline indicates unfreed allocations.",
        "Click any malloc marker on the graph to identify the allocating task in Selection Details.",
        "Open Views -> Stack Usage to inspect minimum remaining free stack bytes per task."
      ]
    },
    {
      num: "05",
      title: "Replace Slow UART printf with Live Signal Plots",
      goal: "Log sensor/control values at microsecond speed and plot them.",
      steps: [
        "Register a channel once: xTraceStringRegister(\"ADC\", &xAdcCh);",
        "Log numeric data: xTracePrintF(xAdcCh, \"ch0=%d\", (TraceBaseType_t)val);",
        "Open Views -> User Events Signal Plot to see the waveform aligned with RTOS scheduling.",
        "For multi-field strings, open View -> Signal Setup and test a PCRE regex in Signal Tester."
      ]
    },
    {
      num: "06",
      title: "Build a Software Logic Analyzer (Intervals & FSMs)",
      goal: "Visualize protocol/driver states alongside tasks.",
      steps: [
        "Instrument states with xTraceStateMachineCreate/SetState (or log state strings on a User Event channel).",
        "Open Views -> Intervals and State Machines and add a Custom State Machine or Custom Interval.",
        "Click Test -> Save, then open Views -> State Machine Graph for the transition diagram.",
        "In Trace View, use View -> Add Field -> Interval field to show states next to CPU scheduling."
      ]
    },
    {
      num: "07",
      title: "Trace Bare-Metal Systems (No RTOS)",
      goal: "Get timeline & profiling without an RTOS kernel.",
      steps: [
        "Use the BareMetal TraceRecorder port (docs/BareMetal/Recorder-BareMetal.xml).",
        "Register interrupts via xTraceISRRegister/Begin/End.",
        "Wrap major functions or state handlers with xTraceRunnableRegister/Start/Stop.",
        "View runnable Execution/Response times, User Events, and Signal Plots just like RTOS tasks."
      ]
    },
    {
      num: "08",
      title: "Fix Dropped Events & Multi-Gigabyte Traces",
      goal: "Keep long streams lossless and PC RAM happy.",
      steps: [
        "In Live Stream, check 'Disable Live Visualization' during long soak tests, then use Trace Preview afterward.",
        "If Dropped Events > 0: increase RTT/stream buffer size, raise J-Link speed, or shorten TRC_CFG_CTRL_TASK_DELAY.",
        "Reduce target bandwidth with TRC_CFG_SCHEDULING_ONLY = 1 or TRC_CFG_INCLUDE_OSTICK_EVENTS = 0.",
        "If tasks appear as one giant instance, add xTraceTaskInstanceFinishedNow() per loop iteration."
      ]
    }
  ],
  labelColors: [
    { name: "Red Label", hex: "#ef4444", desc: "Blocking service call (waiting on queue, semaphore, or mutex)" },
    { name: "Green Label", hex: "#22c55e", desc: "Successful return / resume from a blocking service call" },
    { name: "Orange Label", hex: "#f97316", desc: "Service call returned because its timeout expired" },
    { name: "White Label", hex: "#cbd5e1", desc: "Non-blocking service call OR unconditional delay (e.g., vTaskDelay)" },
    { name: "Yellow Label", hex: "#eab308", desc: "User Event logged by your application (xTracePrint / xTracePrintF)" },
    { name: "Light Blue Label", hex: "#38bdf8", desc: "Kernel notice such as 'Actor Ready' (task entered ready state)" },
    { name: "Gray Square (Edge)", hex: "#64748b", desc: "Event Hotspot: hidden packed events—zoom in or filter to inspect" }
  ],
  shortcuts: [
    ["F1", "Context-sensitive User Manual for the active view"],
    ["Ctrl + F", "Open Quick Finder (supports TQL queries)"],
    ["Ctrl + Shift + F", "Open Full Finder (exhaustive trace search)"],
    ["Ctrl + G", "Jump directly to a timestamp"],
    ["G / M / S", "Switch Trace View preset: Gantt / Merged / Split"],
    ["L", "Toggle Dynamic Legend vs. Background Legend"],
    ["F8", "Jump between matching Red blocking call & Green return"],
    ["Ctrl + Wheel / +/-", "Zoom timeline in / out (also Mouse Back/Forward)"],
    ["Shift + Wheel", "Scroll timeline horizontally"],
    ["Click, then Shift+Click", "Measure exact elapsed time between any two events"],
    ["Left / Right Click Name", "Dynamic Legend: jump to Next / Previous actor instance"],
    ["Double-Click", "Actor -> Instance Details; Service Call -> Object History"]
  ],
  presets: [
    ["Gantt (G)", "One lane per actor. Best for periodic patterns, rare tasks, and spotting ISR rates."],
    ["Merged (M)", "Single column with sideways preemption indents. Best for execution order (offline traces)."],
    ["Split (S)", "Two indented columns: Tasks separate from ISRs. Cuts interrupt clutter."],
    ["Flat", "All actors flattened into one single column per CPU core."],
    ["Intervals", "Hides scheduling and shows only Interval/State Machine fields."],
    ["Time Modes", "View -> Time Format (Trace Time, Native Ticks, Event Index, Wall Time) & Time Offset Mode."]
  ]
};
