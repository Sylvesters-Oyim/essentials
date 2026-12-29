// macOS screensaver: a WebKit view showing the bundled app/index.html.
#import <ScreenSaver/ScreenSaver.h>
#import <WebKit/WebKit.h>

@interface AminoAcidsView : ScreenSaverView
@property (nonatomic, strong) WKWebView *web;
@end

@interface WKWebView (Occlusion)
- (void)_setWindowOcclusionDetectionEnabled:(BOOL)enabled;
@end

@implementation AminoAcidsView

- (instancetype)initWithFrame:(NSRect)frame isPreview:(BOOL)isPreview {
    if ((self = [super initWithFrame:frame isPreview:isPreview])) {
        self.wantsLayer = YES;
        self.layer.backgroundColor = NSColor.blackColor.CGColor;
        // Recent macOS keeps the host process alive after the saver ends. Without
        // this the page would go on animating, unseen.
        [NSDistributedNotificationCenter.defaultCenter addObserver:self selector:@selector(close)
            name:@"com.apple.screensaver.willstop" object:nil];
    }
    return self;
}

- (void)dealloc {
    [NSDistributedNotificationCenter.defaultCenter removeObserver:self];
}

- (void)close {
    [self.web removeFromSuperview];
    self.web = nil;
}

- (void)startAnimation {
    [super startAnimation];
    if (self.web) return;
    WKWebView *web = [[WKWebView alloc] initWithFrame:self.bounds
                                        configuration:[WKWebViewConfiguration new]];
    web.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    web.underPageBackgroundColor = NSColor.blackColor;
    // The screensaver window counts as hidden, and WebKit pauses hidden pages.
    if ([web respondsToSelector:@selector(_setWindowOcclusionDetectionEnabled:)])
        [web _setWindowOcclusionDetectionEnabled:NO];
    NSURL *app = [[NSBundle bundleForClass:self.class].resourceURL URLByAppendingPathComponent:@"app" isDirectory:YES];
    [web loadFileURL:[app URLByAppendingPathComponent:@"index.html"] allowingReadAccessToURL:app];
    [self addSubview:web];
    self.web = web;
}

- (void)stopAnimation {
    [self close];
    [super stopAnimation];
}

// Leave all input to the screensaver engine, so any key or movement ends it.
- (NSView *)hitTest:(NSPoint)point { return nil; }
- (BOOL)hasConfigureSheet { return NO; }
- (NSWindow *)configureSheet { return nil; }

@end
