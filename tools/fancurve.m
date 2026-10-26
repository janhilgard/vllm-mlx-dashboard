// fancurve: a fan curve for the Mac Studio that starts earlier and goes higher than macOS's own.
// macOS holds the fans at 2,500 of 3,625 rpm while thermal pressure turns "heavy" at a die of ~63 °C and the
// GPU drops from 1,380 to 700-900 MHz (seen 2026-10-12 and 10-14 under sustained decode).
//
// Every 2 s it reads the hottest SoC die sensor (HID "PMU tdie*") and the thermal pressure level, and sets
//   die <= 50 °C at nominal pressure: macOS's own control (manual mode off);
//   otherwise both fans to max(curve, floor): curve 1,800 rpm at 50 °C rising linearly to the fans' maximum
//   at 62 °C; floor 3,000 rpm at moderate pressure and the maximum at heavy or worse.
// Speeds rise at once and fall at most 150 rpm per tick. Control returns to macOS after 60 s at or below 48 °C
// at nominal pressure, on SIGTERM/SIGINT, and on an SMC write error. Each mode change and every target change
// of 200 rpm or more is logged to stdout.
//
// Needs root (SMC writes: F<n>md manual mode, F<n>Tg target). Run by the LaunchDaemon cz.hilgard.fancurve.
// Build: clang -O2 -fobjc-arc -framework Foundation -framework IOKit fancurve.m -o fancurve
#import <Foundation/Foundation.h>
#import <IOKit/IOKitLib.h>
#include <notify.h>
#include <signal.h>

typedef struct __IOHIDEventSystemClient *IOHIDEventSystemClientRef;
typedef struct __IOHIDServiceClient *IOHIDServiceClientRef;
typedef struct __IOHIDEvent *IOHIDEventRef;
extern IOHIDEventSystemClientRef IOHIDEventSystemClientCreate(CFAllocatorRef allocator);
extern int IOHIDEventSystemClientSetMatching(IOHIDEventSystemClientRef client, CFDictionaryRef matching);
extern CFArrayRef IOHIDEventSystemClientCopyServices(IOHIDEventSystemClientRef client);
extern IOHIDEventRef IOHIDServiceClientCopyEvent(IOHIDServiceClientRef service, int64_t type, int32_t options,
                                                 int64_t timestamp);
extern CFTypeRef IOHIDServiceClientCopyProperty(IOHIDServiceClientRef service, CFStringRef key);
extern double IOHIDEventGetFloatValue(IOHIDEventRef event, int32_t field);
enum { kTemperatureEvent = 15 };

static const double kAutoBelow = 50, kReleaseAt = 48, kFullAt = 62;
static const double kCurveStart = 1800, kModerateFloor = 3000, kStepDown = 150;
static const int kTickSeconds = 2, kReleaseTicks = 30;

// The hottest SoC die sensor, °C; NAN when none reads.
static double dieTemperature(IOHIDEventSystemClientRef client) {
  double hottest = NAN;
  NSArray *services = CFBridgingRelease(IOHIDEventSystemClientCopyServices(client));
  for (id item in services) {
    IOHIDServiceClientRef service = (__bridge IOHIDServiceClientRef)item;
    NSString *name = CFBridgingRelease(IOHIDServiceClientCopyProperty(service, CFSTR("Product")));
    if (![name hasPrefix:@"PMU tdie"]) continue;
    IOHIDEventRef event = IOHIDServiceClientCopyEvent(service, kTemperatureEvent, 0, 0);
    if (!event) continue;
    const double celsius = IOHIDEventGetFloatValue(event, kTemperatureEvent << 16);
    CFRelease(event);
    if (celsius > 0 && celsius < 130 && !(hottest >= celsius)) hottest = celsius;
  }
  return hottest;
}

// AppleSMC's user-client protocol (selector 2, one 80-byte struct in and out).
typedef struct {
  uint32_t key;
  struct { uint8_t major, minor, build, reserved; uint16_t release; } version;
  struct { uint16_t version, length; uint32_t cpuPLimit, gpuPLimit, memPLimit; } limit;
  struct { uint32_t dataSize, dataType; uint8_t dataAttributes; } info;
  uint8_t result, status, command;
  uint32_t data32;
  uint8_t bytes[32];
} SMCKeyData;

static io_connect_t smc;
static uint32_t fourcc(const char *s) {
  return (uint32_t)s[0] << 24 | (uint32_t)s[1] << 16 | (uint32_t)s[2] << 8 | (uint32_t)s[3];
}
static bool smcCall(SMCKeyData *in, SMCKeyData *out) {
  size_t size = sizeof(*out);
  return IOConnectCallStructMethod(smc, 2, in, sizeof(*in), out, &size) == KERN_SUCCESS && !out->result;
}
static bool smcInfo(const char *key, SMCKeyData *info) {
  SMCKeyData in = {0};
  in.key = fourcc(key);
  in.command = 9;
  return smcCall(&in, info);
}
static bool smcReadFloat(const char *key, float *value) {
  SMCKeyData info = {0}, in = {0}, out = {0};
  if (!smcInfo(key, &info) || info.info.dataSize != 4) return false;
  in.key = fourcc(key);
  in.info = info.info;
  in.command = 5;
  if (!smcCall(&in, &out)) return false;
  memcpy(value, out.bytes, 4);
  return true;
}
static bool smcWrite(const char *key, const void *bytes, uint32_t size) {
  SMCKeyData info = {0}, in = {0}, out = {0};
  if (!smcInfo(key, &info) || info.info.dataSize != size) return false;
  in.key = fourcc(key);
  in.info = info.info;
  in.command = 6;
  memcpy(in.bytes, bytes, size);
  return smcCall(&in, &out);
}

static int fans = 2;
static float maximum = 3625;

static bool setManual(bool manual) {
  bool ok = true;
  for (int fan = 0; fan < fans; ++fan) {
    char key[5];
    snprintf(key, sizeof(key), "F%dmd", fan);
    const uint8_t mode = manual ? 1 : 0;
    ok = smcWrite(key, &mode, 1) && ok;
  }
  return ok;
}
static bool setTarget(float rpm) {
  bool ok = true;
  for (int fan = 0; fan < fans; ++fan) {
    char key[5];
    snprintf(key, sizeof(key), "F%dTg", fan);
    ok = smcWrite(key, &rpm, 4) && ok;
  }
  return ok;
}

static volatile sig_atomic_t stopping = 0;
static void onSignal(int signal) { (void)signal; stopping = 1; }

static void say(NSString *line) {
  NSDateFormatter *format = [NSDateFormatter new];
  format.dateFormat = @"yyyy-MM-dd HH:mm:ss";
  printf("%s %s\n", [format stringFromDate:[NSDate date]].UTF8String, line.UTF8String);
  fflush(stdout);
}

int main(void) {
  @autoreleasepool {
    io_service_t service = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("AppleSMC"));
    if (!service || IOServiceOpen(service, mach_task_self(), 0, &smc) != KERN_SUCCESS) {
      say(@"no AppleSMC connection");
      return 1;
    }
    IOObjectRelease(service);
    float count = 0;
    SMCKeyData info = {0}, in = {0}, out = {0};
    if (smcInfo("FNum", &info)) {
      in.key = fourcc("FNum");
      in.info = info.info;
      in.command = 5;
      if (smcCall(&in, &out)) count = out.bytes[0];
    }
    if (count >= 1 && count <= 8) fans = (int)count;
    smcReadFloat("F0Mx", &maximum);
    IOHIDEventSystemClientRef client = IOHIDEventSystemClientCreate(kCFAllocatorDefault);
    IOHIDEventSystemClientSetMatching(client,
                                      (__bridge CFDictionaryRef)@{@"PrimaryUsagePage" : @0xff00, @"PrimaryUsage" : @5});
    int token = 0;
    notify_register_check("com.apple.system.thermalpressurelevel", &token);
    signal(SIGTERM, onSignal);
    signal(SIGINT, onSignal);
    say([NSString stringWithFormat:@"started: %d fans, max %.0f rpm; auto at or below %.0f °C, full at %.0f °C",
                                   fans, maximum, kAutoBelow, kFullAt]);
    // A manual mode left behind by a killed run goes back to macOS first.
    setManual(false);
    bool manual = false;
    float target = 0, logged = 0;
    int coolTicks = 0;
    while (!stopping) {
      const double die = dieTemperature(client);
      uint64_t pressure = 0;
      if (token) notify_get_state(token, &pressure);
      if (isnan(die)) {
        if (manual) {
          setManual(false);
          manual = false;
          say(@"no die temperature: back to macOS's control");
        }
        sleep(kTickSeconds);
        continue;
      }
      double want = 0;
      if (die > kAutoBelow || pressure >= 1) {
        const double t = fmin(1, fmax(0, (die - kAutoBelow) / (kFullAt - kAutoBelow)));
        want = kCurveStart + t * (maximum - kCurveStart);
        if (pressure >= 1) want = fmax(want, kModerateFloor);
        if (pressure >= 2) want = maximum;
        want = fmin(maximum, want);
      }
      if (!manual) {
        if (want > 0) {
          manual = true;
          coolTicks = 0;
          target = (float)want;
          if (!setManual(true) || !setTarget(target)) {
            setManual(false);
            manual = false;
            say(@"SMC write failed: macOS keeps control");
            sleep(30);
            continue;
          }
          logged = target;
          say([NSString stringWithFormat:@"manual: die %.1f °C, pressure %llu -> %.0f rpm", die, pressure, target]);
        }
      } else {
        coolTicks = die <= kReleaseAt && pressure == 0 ? coolTicks + 1 : 0;
        if (coolTicks >= kReleaseTicks) {
          setManual(false);
          manual = false;
          say([NSString stringWithFormat:@"auto: die %.1f °C for %d s", die, kReleaseTicks * kTickSeconds]);
        } else {
          // Rise at once, fall gently; below the curve's start the floor holds until release.
          const float next = (float)fmax(want > 0 ? want : kCurveStart, target - kStepDown);
          if (fabsf(next - target) >= 25) target = next;
          // Re-assert the mode and target each tick: macOS may take a fan back.
          if (!setManual(true) || !setTarget(target)) {
            setManual(false);
            manual = false;
            say(@"SMC write failed: back to macOS's control");
            sleep(30);
            continue;
          }
          if (fabsf(target - logged) >= 200) {
            say([NSString stringWithFormat:@"target %.0f rpm: die %.1f °C, pressure %llu", target, die, pressure]);
            logged = target;
          }
        }
      }
      sleep(kTickSeconds);
    }
    setManual(false);
    say(@"stopped: back to macOS's control");
    IOServiceClose(smc);
  }
  return 0;
}
