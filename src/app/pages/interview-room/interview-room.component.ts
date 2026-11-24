import {CommonModule} from '@angular/common';
import {Component, ElementRef, HostListener, NgZone, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {apiError} from '../../core/api-error';
import {ApiStatusService} from '../../core/api-status.service';
import {AuthService} from '../../core/auth.service';
import {TokenStorageService} from '../../core/token-storage.service';
import {Interview} from '../../models/api.models';
import {InterviewApiService, RtcConfig} from '../../services/interview-api.service';
import {IconComponent} from '../../shared/icon.component';
import {dateTime, hue, initials} from '../../shared/labels';

type Phase = 'loading' | 'lobby' | 'room' | 'ended' | 'error';
type Link = 'idle' | 'connecting' | 'waiting' | 'calling' | 'connected' | 'reconnecting' | 'replaced';
interface ChatLine { mine: boolean; text: string; at: Date; }

const DEFAULT_RTC: RtcConfig = {
  iceServers: [{urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']}],
  opensMinutesBefore: 60, closesMinutesAfter: 120
};

/**
 * SmartRecruit's own interview room. Audio and video go straight from one browser to the other (WebRTC);
 * the Interview Service only relays the set-up messages, chat lines and camera/microphone state.
 * The recruiter starts the call; the candidate answers. Either side can leave and come back.
 */
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="studio" [class.in-call]="phase === 'room'">
      <header class="studio-bar">
        <a class="studio-back" [routerLink]="'/interviews'" (click)="leave(false)"><sr-icon name="back" /><span>Interviews</span></a>
        <div class="studio-title" *ngIf="interview as i">
          <strong>{{ i.jobTitle || 'Interview' }}</strong>
          <small>with {{ peerLabel }} · {{ dateTime(i.scheduledAt) }}</small>
        </div>
        <span class="grow"></span>
        <span class="studio-timer" *ngIf="phase === 'room' && link === 'connected'" aria-label="Time in the interview">
          <i class="rec" aria-hidden="true"></i>{{ clock(elapsed) }}<small *ngIf="interview"> / {{ interview.durationMinutes }} min</small></span>
        <span class="studio-state" [attr.data-link]="link" role="status" aria-live="polite" *ngIf="phase === 'room'">{{ linkLabel }}</span>
      </header>

      <!-- loading / errors -->
      <div class="studio-center" *ngIf="phase === 'loading'"><div class="spinner" aria-hidden="true"></div><p>Opening the interview room…</p></div>
      <div class="studio-center" *ngIf="phase === 'error'">
        <span class="empty-mark"><sr-icon name="alert" /></span>
        <h2>{{ errorTitle }}</h2><p>{{ errorText }}</p>
        <a class="btn btn-sun" routerLink="/interviews">Back to interviews</a>
      </div>

      <!-- ============ lobby: check camera and microphone before joining -->
      <div class="lobby" *ngIf="phase === 'lobby' && interview as i">
        <section class="lobby-preview">
          <div class="video-frame">
            <video #preview autoplay playsinline muted [class.hidden]="!camOn || !hasVideo"></video>
            <div class="video-off" *ngIf="!camOn || !hasVideo">
              <span class="avatar xl" [attr.data-tone]="hue(myName)">{{ initials(myName) }}</span>
              <small>{{ !hasVideo ? 'No camera found' : 'Your camera is off' }}</small>
            </div>
            <div class="meter" *ngIf="hasAudio" aria-hidden="true"><b [style.width.%]="micLevel"></b></div>
          </div>
          <div class="lobby-controls">
            <button type="button" class="round" [class.off]="!micOn" (click)="toggleMic()" [disabled]="!hasAudio"
                    [attr.aria-pressed]="micOn" [attr.aria-label]="micOn ? 'Turn microphone off' : 'Turn microphone on'"><sr-icon [name]="micOn ? 'mic' : 'mic-off'" /></button>
            <button type="button" class="round" [class.off]="!camOn" (click)="toggleCam()" [disabled]="!hasVideo"
                    [attr.aria-pressed]="camOn" [attr.aria-label]="camOn ? 'Turn camera off' : 'Turn camera on'"><sr-icon [name]="camOn ? 'video' : 'video-off'" /></button>
          </div>
          <div class="devices" *ngIf="cameras.length > 1 || microphones.length > 1">
            <label *ngIf="cameras.length > 1"><span>Camera</span>
              <select [(ngModel)]="cameraId" (ngModelChange)="restartMedia()"><option *ngFor="let d of cameras" [value]="d.deviceId">{{ d.label || 'Camera' }}</option></select></label>
            <label *ngIf="microphones.length > 1"><span>Microphone</span>
              <select [(ngModel)]="microphoneId" (ngModelChange)="restartMedia()"><option *ngFor="let d of microphones" [value]="d.deviceId">{{ d.label || 'Microphone' }}</option></select></label>
          </div>
          <p class="media-note" *ngIf="mediaError">{{ mediaError }}</p>
        </section>

        <section class="lobby-info">
          <span class="badge-new" *ngIf="opensIn <= 0 && closesIn > 0">The room is open</span>
          <h1>{{ i.jobTitle || 'Interview' }}</h1>
          <p class="lobby-with">with <strong>{{ peerLabel }}</strong></p>
          <ul class="lobby-facts">
            <li><sr-icon name="calendar" />{{ dateTime(i.scheduledAt) }}</li>
            <li><sr-icon name="clock" />{{ i.durationMinutes }} minutes</li>
            <li><sr-icon name="shield" />Private: only you and {{ peerFirst }} can enter</li>
          </ul>
          <blockquote class="quote" *ngIf="i.notes">{{ i.notes }}</blockquote>

          <ng-container *ngIf="opensIn > 0">
            <div class="countdown" role="timer"><small>The room opens in</small><b>{{ countdown(opensIn) }}</b></div>
            <p class="small">You can test your camera and microphone now. This page lets you in as soon as the room opens.</p>
          </ng-container>
          <ng-container *ngIf="opensIn <= 0 && closesIn > 0">
            <button class="btn btn-sun btn-lg btn-block" type="button" (click)="join()"><sr-icon name="video" />Join the interview</button>
            <p class="small">{{ isRecruiter ? 'The candidate sees you as soon as they join.' : 'The recruiter sees you as soon as they join.' }} Check that you're in a quiet place with good light.</p>
          </ng-container>
          <div class="alert notice" *ngIf="closesIn <= 0"><p>This interview's room has closed. {{ isRecruiter ? 'Reschedule it from Interviews if you still need to meet.' : 'Ask the recruiter for a new time from Interviews.' }}</p></div>
          <a class="btn btn-on-dark btn-sm" *ngIf="i.externalMeetingUrl" [href]="i.externalMeetingUrl" target="_blank" rel="noopener" style="justify-self:start">
            <sr-icon name="external" />Use the outside link instead</a>
        </section>
      </div>

      <!-- ============ the call -->
      <div class="call" *ngIf="phase === 'room'">
        <section class="stage" aria-label="Video">
          <div class="video-frame remote">
            <video #remote autoplay playsinline [class.hidden]="!(peerPresent && peerCam && remoteHasVideo)"></video>
            <div class="video-off" *ngIf="!(peerPresent && peerCam && remoteHasVideo)">
              <span class="avatar xl" [attr.data-tone]="hue(peerName)" [class.pulse]="!peerPresent">{{ initials(peerName) }}</span>
              <strong>{{ !peerPresent ? 'Waiting for ' + peerFirst + ' to join' : link !== 'connected' ? 'Connecting to ' + peerFirst + '…' : peerFirst + "'s camera is off" }}</strong>
              <small *ngIf="!peerPresent">They'll appear here as soon as they enter the room. Keep this page open.</small>
            </div>
            <span class="name-tag" *ngIf="peerPresent"><sr-icon [name]="peerMic ? 'mic' : 'mic-off'" />{{ peerName }}<span *ngIf="peerSharing"> · sharing their screen</span></span>
          </div>
          <div class="video-frame self" [class.sharing]="sharing">
            <video #local autoplay playsinline muted [class.hidden]="!(camOn && hasVideo) && !sharing"></video>
            <div class="video-off" *ngIf="!(camOn && hasVideo) && !sharing"><span class="avatar" [attr.data-tone]="hue(myName)">{{ initials(myName) }}</span></div>
            <span class="name-tag"><sr-icon [name]="micOn ? 'mic' : 'mic-off'" />You{{ sharing ? ' · sharing your screen' : '' }}</span>
          </div>
        </section>

        <aside class="side" *ngIf="panel" [attr.aria-label]="panel === 'chat' ? 'Chat' : 'Interview details'">
          <div class="side-tabs" role="tablist">
            <button role="tab" type="button" [attr.aria-selected]="panel === 'chat'" (click)="openPanel('chat')">Chat</button>
            <button role="tab" type="button" [attr.aria-selected]="panel === 'details'" (click)="openPanel('details')">Details</button>
            <button type="button" class="side-close" aria-label="Close the panel" (click)="panel = null"><sr-icon name="x" /></button>
          </div>
          <ng-container *ngIf="panel === 'chat'">
            <div class="chat" #chatLog aria-live="polite">
              <p class="chat-empty" *ngIf="!chat.length">Messages stay in this interview only. Use them to share a link or spell a name.</p>
              <div class="chat-line" *ngFor="let line of chat" [class.mine]="line.mine">
                <small>{{ line.mine ? 'You' : peerFirst }} · {{ line.at | date:'HH:mm' }}</small><p>{{ line.text }}</p>
              </div>
            </div>
            <form class="chat-form" (ngSubmit)="sendChat()">
              <input name="draft" [(ngModel)]="draft" placeholder="Write a message" autocomplete="off" maxlength="1000" aria-label="Message">
              <button class="btn btn-sun btn-sm" type="submit" [disabled]="!draft.trim() || !peerPresent">Send</button>
            </form>
          </ng-container>
          <div class="details" *ngIf="panel === 'details' && interview as i">
            <h3>{{ i.jobTitle || 'Interview' }}</h3>
            <p>with {{ peerLabel }}</p>
            <ul class="lobby-facts">
              <li><sr-icon name="calendar" />{{ dateTime(i.scheduledAt) }}</li>
              <li><sr-icon name="clock" />{{ i.durationMinutes }} minutes planned</li>
            </ul>
            <blockquote class="quote" *ngIf="i.notes">{{ i.notes }}</blockquote>
            <p class="small">Audio and video go directly between your two browsers. SmartRecruit does not record interviews.</p>
          </div>
        </aside>

        <nav class="dock" aria-label="Call controls">
          <button type="button" class="round" [class.off]="!micOn" (click)="toggleMic()" [disabled]="!hasAudio" [attr.aria-pressed]="micOn"
                  [attr.aria-label]="micOn ? 'Mute microphone (M)' : 'Unmute microphone (M)'" [title]="micOn ? 'Mute (M)' : 'Unmute (M)'"><sr-icon [name]="micOn ? 'mic' : 'mic-off'" /></button>
          <button type="button" class="round" [class.off]="!camOn" (click)="toggleCam()" [disabled]="!hasVideo" [attr.aria-pressed]="camOn"
                  [attr.aria-label]="camOn ? 'Turn camera off (V)' : 'Turn camera on (V)'" [title]="camOn ? 'Camera off (V)' : 'Camera on (V)'"><sr-icon [name]="camOn ? 'video' : 'video-off'" /></button>
          <button type="button" class="round" [class.on]="sharing" (click)="toggleShare()" *ngIf="canShare" [attr.aria-pressed]="sharing"
                  [attr.aria-label]="sharing ? 'Stop sharing your screen' : 'Share your screen'" [title]="sharing ? 'Stop sharing' : 'Share screen'"><sr-icon name="screen" /></button>
          <button type="button" class="round" [class.on]="panel === 'chat'" (click)="openPanel(panel === 'chat' ? null : 'chat')" aria-label="Chat" title="Chat">
            <sr-icon name="chat" /><span class="dot" *ngIf="unread">{{ unread }}</span></button>
          <button type="button" class="round" [class.on]="panel === 'details'" (click)="openPanel(panel === 'details' ? null : 'details')" aria-label="Interview details" title="Details"><sr-icon name="help" /></button>
          <button type="button" class="leave" (click)="leave(true)"><sr-icon name="phone-off" />Leave</button>
        </nav>
      </div>

      <!-- ============ after the call -->
      <div class="studio-center" *ngIf="phase === 'ended'">
        <span class="empty-mark"><sr-icon name="check" /></span>
        <h2>{{ link === 'replaced' ? 'You joined from another window' : 'You left the interview' }}</h2>
        <p>{{ link === 'replaced' ? 'The interview continues in your other window or tab.' : isRecruiter ? 'If the interview is over, mark it as done so the candidate knows what happens next.' : 'The recruiter will update your application. You will get a notification.' }}</p>
        <div class="row" style="justify-content:center">
          <button class="btn btn-sun" type="button" *ngIf="link !== 'replaced'" (click)="rejoin()"><sr-icon name="video" />Rejoin</button>
          <button class="btn btn-on-dark" type="button" *ngIf="isRecruiter && link !== 'replaced' && interview?.status === 'SCHEDULED'" [disabled]="markingDone" (click)="markDone()"><sr-icon name="check" />Mark as done</button>
          <a class="btn btn-on-dark" routerLink="/interviews">Back to interviews</a>
        </div>
      </div>
    </div>
  `
})
export class InterviewRoomComponent implements OnInit, OnDestroy {
  @ViewChild('preview') previewEl?: ElementRef<HTMLVideoElement>;
  @ViewChild('local') localEl?: ElementRef<HTMLVideoElement>;
  @ViewChild('remote') remoteEl?: ElementRef<HTMLVideoElement>;
  @ViewChild('chatLog') chatLog?: ElementRef<HTMLElement>;

  readonly dateTime = dateTime;
  readonly initials = initials;
  readonly hue = hue;

  phase: Phase = 'loading';
  link: Link = 'idle';
  interview: Interview | null = null;
  errorTitle = '';
  errorText = '';
  rtc = DEFAULT_RTC;

  // local media
  stream: MediaStream | null = null;
  screen: MediaStream | null = null;
  micOn = true;
  camOn = true;
  hasAudio = false;
  hasVideo = false;
  sharing = false;
  mediaError = '';
  micLevel = 0;
  cameras: MediaDeviceInfo[] = [];
  microphones: MediaDeviceInfo[] = [];
  cameraId = '';
  microphoneId = '';
  readonly canShare = typeof navigator !== 'undefined' && !!navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices;

  // the other person
  peerPresent = false;
  peerName = '';
  peerMic = true;
  peerCam = true;
  peerSharing = false;
  remoteHasVideo = false;

  // panels
  panel: 'chat' | 'details' | null = null;
  chat: ChatLine[] = [];
  draft = '';
  unread = 0;

  // timing
  now = Date.now();
  connectedAt = 0;
  markingDone = false;

  private id = '';
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private remoteStream: MediaStream | null = null;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private retries = 0;
  private everOpened = false;
  private leaving = false;
  private ticker?: ReturnType<typeof setInterval>;
  private pinger?: ReturnType<typeof setInterval>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private audioContext?: AudioContext;
  private meterFrame = 0;

  constructor(private readonly route: ActivatedRoute, private readonly router: Router, private readonly api: InterviewApiService,
              public readonly auth: AuthService, private readonly tokens: TokenStorageService, private readonly toast: ApiStatusService,
              private readonly zone: NgZone) {}

  get isRecruiter() { return this.auth.hasRole('RECRUITER'); }
  get myName() { return this.auth.user()?.fullName || (this.isRecruiter ? 'Recruiter' : 'Candidate'); }
  get peerLabel() { return this.isRecruiter ? (this.interview?.candidateName || 'the candidate') : (this.peerName || 'the recruiter'); }
  get peerFirst() { const name = this.isRecruiter ? this.interview?.candidateName : this.peerName; return name?.trim().split(/\s+/)[0] || (this.isRecruiter ? 'the candidate' : 'the recruiter'); }
  get opensIn() { return this.interview ? new Date(this.interview.scheduledAt).getTime() - this.rtc.opensMinutesBefore * 60000 - this.now : 0; }
  get closesIn() {
    if (!this.interview) return 1;
    return new Date(this.interview.scheduledAt).getTime() + (this.interview.durationMinutes + this.rtc.closesMinutesAfter) * 60000 - this.now;
  }
  get elapsed() { return this.connectedAt ? this.now - this.connectedAt : 0; }
  get linkLabel() {
    return ({idle: '', connecting: 'Entering the room…', waiting: 'Waiting for ' + this.peerFirst, calling: 'Connecting…',
      connected: 'Connected', reconnecting: 'Reconnecting…', replaced: 'Moved to another window'} as Record<Link, string>)[this.link];
  }

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') ?? '';
    if (!this.isRecruiter) this.peerName = '';
    this.zone.runOutsideAngular(() => {
      this.ticker = setInterval(() => this.zone.run(() => this.now = Date.now()), 1000);
    });
    this.api.rtcConfig().subscribe({next: config => this.rtc = {...DEFAULT_RTC, ...config, iceServers: config.iceServers?.length ? config.iceServers : DEFAULT_RTC.iceServers}, error: () => undefined});
    this.api.one(this.id, this.isRecruiter).subscribe({
      next: interview => {
        this.interview = interview;
        if (this.isRecruiter) this.peerName = interview.candidateName || 'Candidate';
        document.title = `Interview · ${interview.jobTitle || 'SmartRecruit'}`;
        if (interview.status !== 'SCHEDULED') {
          this.fail(interview.status === 'CANCELLED' ? 'This interview was cancelled' : 'This interview is over',
            interview.status === 'CANCELLED' ? 'Its room is closed. Check Interviews for a new time.' : 'Its room is closed. The recruiter will update the application.');
          return;
        }
        this.phase = 'lobby';
        void this.startMedia();
      },
      error: error => this.fail('This interview could not be opened', apiError(error, 'Check that it is one of your interviews, then try again.'))
    });
  }

  ngOnDestroy() { this.teardown(); }

  @HostListener('window:beforeunload')
  onUnload() { this.ws?.close(1000); }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (this.phase !== 'room' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (event.key === 'm' || event.key === 'M') this.toggleMic();
    if (event.key === 'v' || event.key === 'V') this.toggleCam();
  }

  // ------------------------------------------------------------ media
  async startMedia() {
    this.mediaError = '';
    this.stopTracks(this.stream);
    const audio: MediaTrackConstraints = {echoCancellation: true, noiseSuppression: true, ...(this.microphoneId ? {deviceId: {exact: this.microphoneId}} : {})};
    const video: MediaTrackConstraints = {width: {ideal: 1280}, height: {ideal: 720}, ...(this.cameraId ? {deviceId: {exact: this.cameraId}} : {})};
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({audio, video});
    } catch {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({audio});
        this.mediaError = 'Your camera is not available, so you will join with sound only. Check that no other app is using it.';
      } catch {
        this.stream = null;
        this.mediaError = 'SmartRecruit cannot use your camera or microphone. Allow them in your browser (the camera icon in the address bar), then reload this page.';
      }
    }
    this.hasAudio = !!this.stream?.getAudioTracks().length;
    this.hasVideo = !!this.stream?.getVideoTracks().length;
    this.applyEnabled();
    this.attachLocalVideo();
    this.watchMicLevel();
    await this.listDevices();
    // a call in progress keeps going with the new devices
    this.replaceOutgoing();
  }

  restartMedia() { void this.startMedia(); }

  private async listDevices() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.cameras = devices.filter(d => d.kind === 'videoinput');
      this.microphones = devices.filter(d => d.kind === 'audioinput');
      this.cameraId = this.stream?.getVideoTracks()[0]?.getSettings().deviceId || this.cameraId;
      this.microphoneId = this.stream?.getAudioTracks()[0]?.getSettings().deviceId || this.microphoneId;
    } catch { /* device list is optional */ }
  }

  toggleMic() { if (!this.hasAudio) return; this.micOn = !this.micOn; this.applyEnabled(); this.sendState(); }
  toggleCam() { if (!this.hasVideo) return; this.camOn = !this.camOn; this.applyEnabled(); this.sendState(); }

  private applyEnabled() {
    this.stream?.getAudioTracks().forEach(t => t.enabled = this.micOn);
    this.stream?.getVideoTracks().forEach(t => t.enabled = this.camOn);
  }

  async toggleShare() {
    if (this.sharing) { this.stopShare(); return; }
    try {
      this.screen = await navigator.mediaDevices.getDisplayMedia({video: true, audio: false});
      const track = this.screen.getVideoTracks()[0];
      track.addEventListener('ended', () => this.zone.run(() => this.stopShare()));
      this.sharing = true;
      this.replaceOutgoing();
      this.attachLocalVideo();
      this.sendState();
    } catch { /* the person closed the picker */ }
  }

  private stopShare() {
    this.stopTracks(this.screen);
    this.screen = null;
    this.sharing = false;
    this.replaceOutgoing();
    this.attachLocalVideo();
    this.sendState();
  }

  private attachLocalVideo() {
    setTimeout(() => {
      const show = this.sharing ? this.screen : this.stream;
      if (this.previewEl) this.previewEl.nativeElement.srcObject = this.stream;
      if (this.localEl) this.localEl.nativeElement.srcObject = show;
      if (this.remoteEl && this.remoteStream) this.remoteEl.nativeElement.srcObject = this.remoteStream;
    });
  }

  private watchMicLevel() {
    cancelAnimationFrame(this.meterFrame);
    const track = this.stream?.getAudioTracks()[0];
    if (!track || typeof AudioContext === 'undefined') return;
    try {
      this.audioContext?.close().catch(() => undefined);
      this.audioContext = new AudioContext();
      const analyser = this.audioContext.createAnalyser();
      analyser.fftSize = 256;
      this.audioContext.createMediaStreamSource(new MediaStream([track])).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      this.zone.runOutsideAngular(() => {
        let last = 0;
        const step = (time: number) => {
          this.meterFrame = requestAnimationFrame(step);
          if (time - last < 90) return;
          last = time;
          analyser.getByteFrequencyData(data);
          const level = Math.min(100, Math.round((data.reduce((a, b) => a + b, 0) / data.length) * 1.6));
          if (Math.abs(level - this.micLevel) > 3) this.zone.run(() => this.micLevel = this.micOn ? level : 0);
        };
        this.meterFrame = requestAnimationFrame(step);
      });
    } catch { /* the level meter is a nicety */ }
  }

  // ------------------------------------------------------------ room (signalling)
  join() {
    this.phase = 'room';
    this.leaving = false;
    this.retries = 0;
    this.everOpened = false;
    this.attachLocalVideo();
    this.connect();
  }

  rejoin() { this.link = 'idle'; this.join(); }

  private connect() {
    const token = this.tokens.token;
    if (!token) { void this.router.navigate(['/login'], {queryParams: {expired: 1, returnUrl: this.router.url}}); return; }
    this.link = this.retries ? 'reconnecting' : 'connecting';
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${scheme}://${location.host}/ws/interviews/${encodeURIComponent(this.id)}?access_token=${encodeURIComponent(token)}`);
    this.ws = ws;
    ws.onmessage = event => this.zone.run(() => this.onSignal(event.data));
    ws.onopen = () => this.zone.run(() => {
      this.retries = 0;
      this.everOpened = true;
      clearInterval(this.pinger);
      this.pinger = setInterval(() => this.send({type: 'ping'}), 25000);
    });
    ws.onclose = event => this.zone.run(() => {
      clearInterval(this.pinger);
      if (this.ws !== ws || this.leaving || this.link === 'replaced') return;
      if (event.code === 4001) { this.link = 'replaced'; this.endCall(); this.phase = 'ended'; return; }
      if (!this.everOpened && this.retries >= 1) {
        // refused at the door: the room is closed, the interview changed, or the session expired
        this.endCall();
        this.fail('You could not enter the room', 'The interview may have been moved, cancelled or finished, or the room is not open yet. Check Interviews, then try again.');
        return;
      }
      if (this.retries >= 5) {
        this.endCall();
        this.fail('The connection to the room was lost', 'Check your internet connection, then rejoin from Interviews. If the interview time has passed, the room may be closed.');
        return;
      }
      this.link = 'reconnecting';
      const wait = [1000, 2000, 4000, 8000, 12000][this.retries++];
      this.retryTimer = setTimeout(() => this.connect(), wait);
    });
  }

  private onSignal(raw: string) {
    let message: any;
    try { message = JSON.parse(raw); } catch { return; }
    if (message.type === 'welcome') {
      this.peerPresent = !!message.peerPresent;
      if (message.peerName && !this.isRecruiter) this.peerName = message.peerName;
      this.link = this.peerPresent ? 'calling' : 'waiting';
      this.sendState();
      if (this.peerPresent && this.isRecruiter) void this.call();
      return;
    }
    if (message.type === 'peer-joined') {
      this.peerPresent = true;
      if (message.name && !this.isRecruiter) this.peerName = message.name;
      this.link = 'calling';
      this.resetPeer();
      this.sendState();
      if (this.isRecruiter) void this.call();
      return;
    }
    if (message.type === 'peer-left') {
      this.peerPresent = false;
      this.peerSharing = false;
      this.resetPeer();
      this.link = 'waiting';
      this.connectedAt = 0;
      return;
    }
    if (message.type === 'replaced') { this.link = 'replaced'; return; }
    if (message.type === 'pong') return;
    if (message.from && message.data) void this.onPeerData(message.data);
  }

  private async onPeerData(data: any) {
    switch (data.type) {
      case 'offer': {
        this.resetPeer();
        const pc = this.createPeer();
        await pc.setRemoteDescription({type: 'offer', sdp: data.sdp});
        // answer with our own tracks on the transceivers the recruiter offered
        for (const transceiver of pc.getTransceivers()) {
          const kind = transceiver.receiver.track.kind;
          transceiver.direction = 'sendrecv';
          await transceiver.sender.replaceTrack(this.outgoing(kind));
        }
        await this.flushCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.send({type: 'answer', sdp: answer.sdp});
        break;
      }
      case 'answer':
        if (this.pc && this.pc.signalingState === 'have-local-offer') {
          await this.pc.setRemoteDescription({type: 'answer', sdp: data.sdp});
          await this.flushCandidates();
        }
        break;
      case 'candidate':
        if (!data.candidate) break;
        if (this.pc?.remoteDescription) await this.pc.addIceCandidate(data.candidate).catch(() => undefined);
        else this.pendingCandidates.push(data.candidate);
        break;
      case 'state':
        this.peerMic = data.mic !== false;
        this.peerCam = data.cam !== false;
        this.peerSharing = !!data.sharing;
        break;
      case 'chat':
        if (typeof data.text === 'string' && data.text.trim()) {
          this.chat = [...this.chat, {mine: false, text: data.text.slice(0, 1000), at: new Date()}];
          if (this.panel !== 'chat') this.unread++;
          this.scrollChat();
        }
        break;
    }
  }

  /** The recruiter starts every call (and restarts it after a drop). */
  private async call(iceRestart = false) {
    const pc = iceRestart && this.pc ? this.pc : this.createPeer();
    if (!iceRestart) {
      for (const kind of ['audio', 'video']) {
        pc.addTransceiver(this.outgoing(kind) ?? kind, {direction: 'sendrecv'});
      }
    }
    const offer = await pc.createOffer({iceRestart});
    await pc.setLocalDescription(offer);
    this.send({type: 'offer', sdp: offer.sdp});
  }

  private createPeer(): RTCPeerConnection {
    const pc = new RTCPeerConnection({iceServers: this.rtc.iceServers});
    this.pc = pc;
    this.remoteStream = new MediaStream();
    this.remoteHasVideo = false;
    pc.onicecandidate = event => { if (event.candidate) this.send({type: 'candidate', candidate: event.candidate.toJSON()}); };
    pc.ontrack = event => this.zone.run(() => {
      this.remoteStream?.addTrack(event.track);
      if (event.track.kind === 'video') this.remoteHasVideo = true;
      this.attachLocalVideo();
    });
    pc.onconnectionstatechange = () => this.zone.run(() => {
      if (this.pc !== pc) return;
      if (pc.connectionState === 'connected') {
        if (!this.connectedAt) this.connectedAt = Date.now();
        this.link = 'connected';
      } else if (pc.connectionState === 'disconnected') {
        this.link = 'reconnecting';
      } else if (pc.connectionState === 'failed') {
        this.link = 'reconnecting';
        if (this.isRecruiter) void this.call(true);
      }
    });
    return pc;
  }

  private resetPeer() {
    this.pc?.close();
    this.pc = null;
    this.pendingCandidates = [];
    this.remoteStream?.getTracks().forEach(t => t.stop());
    this.remoteStream = null;
    this.remoteHasVideo = false;
    if (this.remoteEl) this.remoteEl.nativeElement.srcObject = null;
  }

  private async flushCandidates() {
    const queued = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const candidate of queued) await this.pc?.addIceCandidate(candidate).catch(() => undefined);
  }

  /** The track to send for a kind: the shared screen replaces the camera while sharing. */
  private outgoing(kind: string): MediaStreamTrack | null {
    if (kind === 'video' && this.sharing && this.screen) return this.screen.getVideoTracks()[0] ?? null;
    return (kind === 'audio' ? this.stream?.getAudioTracks()[0] : this.stream?.getVideoTracks()[0]) ?? null;
  }

  private replaceOutgoing() {
    if (!this.pc) return;
    for (const transceiver of this.pc.getTransceivers()) {
      const kind = transceiver.receiver.track.kind;
      transceiver.sender.replaceTrack(this.outgoing(kind)).catch(() => undefined);
    }
  }

  private sendState() { this.send({type: 'state', mic: this.micOn && this.hasAudio, cam: (this.camOn && this.hasVideo) || this.sharing, sharing: this.sharing}); }

  private send(message: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  // ------------------------------------------------------------ chat & panels
  openPanel(panel: 'chat' | 'details' | null) {
    this.panel = panel;
    if (panel === 'chat') { this.unread = 0; this.scrollChat(); }
  }

  sendChat() {
    const text = this.draft.trim();
    if (!text || !this.peerPresent) return;
    this.send({type: 'chat', text});
    this.chat = [...this.chat, {mine: true, text, at: new Date()}];
    this.draft = '';
    this.scrollChat();
  }

  private scrollChat() { setTimeout(() => { const log = this.chatLog?.nativeElement; if (log) log.scrollTop = log.scrollHeight; }); }

  // ------------------------------------------------------------ leaving
  leave(stay: boolean) {
    this.leaving = true;
    this.endCall();
    this.ws?.close(1000);
    this.ws = null;
    if (stay && this.phase === 'room') this.phase = 'ended';
  }

  markDone() {
    if (!this.interview) return;
    this.markingDone = true;
    this.api.markDone(this.interview.id).subscribe({
      next: updated => { this.interview = updated; this.markingDone = false; this.toast.show('Interview marked as done. The candidate has been notified.'); void this.router.navigateByUrl('/interviews'); },
      error: error => { this.markingDone = false; this.toast.show(apiError(error, 'The interview could not be updated.'), 'error'); }
    });
  }

  private endCall() {
    clearTimeout(this.retryTimer);
    clearInterval(this.pinger);
    this.resetPeer();
    this.peerPresent = false;
    this.connectedAt = 0;
  }

  private fail(title: string, text: string) {
    this.errorTitle = title;
    this.errorText = text;
    this.phase = 'error';
    this.stopTracks(this.stream);
  }

  private teardown() {
    this.leaving = true;
    clearInterval(this.ticker);
    cancelAnimationFrame(this.meterFrame);
    this.audioContext?.close().catch(() => undefined);
    this.endCall();
    this.ws?.close(1000);
    this.stopTracks(this.stream);
    this.stopTracks(this.screen);
  }

  private stopTracks(stream: MediaStream | null) { stream?.getTracks().forEach(track => track.stop()); }

  clock(ms: number) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
  }

  countdown(ms: number) {
    const minutes = Math.ceil(ms / 60000);
    if (minutes < 60) return minutes <= 1 ? 'less than a minute' : `${minutes} minutes`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} h ${String(minutes % 60).padStart(2, '0')}`;
    const days = Math.floor(hours / 24);
    return days === 1 ? '1 day' : `${days} days`;
  }
}
