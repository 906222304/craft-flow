// Local-only MP4 metadata and first-frame check for Craft Flow. Never give
// the source resolver a caller-provided URL. The server checks the MP4 boxes
// before calling us, and passes the absolute path of its own temporary copy.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <initguid.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <mferror.h>
#include <wincodec.h>
#include <stdio.h>
#include <wchar.h>

template<class T> class ComPtr {
    T* pointer = nullptr;
public:
    ComPtr() = default;
    ComPtr(const ComPtr&) = delete;
    ComPtr& operator=(const ComPtr&) = delete;
    ~ComPtr() { if (pointer) pointer->Release(); }
    T* operator->() const { return pointer; }
    T* Get() const { return pointer; }
    T** GetAddressOf() { return &pointer; }
};
static constexpr ULONGLONG maxFile = 128ull * 1024 * 1024;
static constexpr ULONGLONG maxImageFile = 32ull * 1024 * 1024;

static bool wicAvailable() {
    ComPtr<IWICImagingFactory> factory;
    return SUCCEEDED(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER,
                                      IID_PPV_ARGS(factory.GetAddressOf())));
}

static bool hasLocalDrive(const wchar_t* path) {
    const size_t n = wcslen(path);
    if (n < 8 || !((path[0] >= 'A' && path[0] <= 'Z') || (path[0] >= 'a' && path[0] <= 'z')) ||
        path[1] != ':' || path[2] != L'\\' || wcschr(path + 2, L':')) return false;
    const wchar_t drive[] = {path[0], L':', L'\\', 0};
    const UINT type = GetDriveTypeW(drive);
    return type == DRIVE_FIXED || type == DRIVE_REMOVABLE || type == DRIVE_RAMDISK;
}

static bool endsWith(const wchar_t* path, const wchar_t* ext) {
    const size_t n = wcslen(path), m = wcslen(ext);
    return n > m && _wcsicmp(path + n - m, ext) == 0;
}

static bool localImagePath(const wchar_t* path, bool* isJpeg) {
    if (!hasLocalDrive(path)) return false;
    const bool jpg = endsWith(path, L".jpg") || endsWith(path, L".jpeg");
    if (!jpg && !endsWith(path, L".png") && !endsWith(path, L".webp")) return false;
    WIN32_FILE_ATTRIBUTE_DATA file{};
    if (!GetFileAttributesExW(path, GetFileExInfoStandard, &file) ||
        (file.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT)) ||
        file.nFileSizeHigh || !file.nFileSizeLow || file.nFileSizeLow > maxImageFile) return false;
    if (isJpeg) *isJpeg = jpg;
    return true;
}

static bool validPngOutput(const wchar_t* path) {
    if (!hasLocalDrive(path) || !endsWith(path, L".png")) return false;
    const wchar_t* sep = wcsrchr(path, L'\\');
    if (!sep || sep <= path + 2) return false;
    wchar_t dir[MAX_PATH * 2]{};
    const size_t len = (size_t)(sep - path);
    if (len >= MAX_PATH * 2) return false;
    wcsncpy(dir, path, len);
    dir[len] = 0;
    WIN32_FILE_ATTRIBUTE_DATA d{};
    if (!GetFileAttributesExW(dir, GetFileExInfoStandard, &d) ||
        !(d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) ||
        (d.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) return false;
    return true;
}

static bool convertToPng(const wchar_t* src, const wchar_t* dst) {
    bool isJpeg = false;
    if (!localImagePath(src, &isJpeg) || !validPngOutput(dst)) return false;
    ComPtr<IWICImagingFactory> factory;
    if (FAILED(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER,
                                IID_PPV_ARGS(factory.GetAddressOf())))) return false;
    ComPtr<IWICBitmapDecoder> decoder;
    if (FAILED(factory->CreateDecoderFromFilename(src, nullptr, GENERIC_READ,
                                                  WICDecodeMetadataCacheOnDemand,
                                                  decoder.GetAddressOf()))) return false;
    ComPtr<IWICBitmapFrameDecode> frame;
    if (FAILED(decoder->GetFrame(0, frame.GetAddressOf()))) return false;
    UINT width = 0, height = 0;
    if (FAILED(frame->GetSize(&width, &height)) || !width || !height) return false;
    ComPtr<IWICFormatConverter> converter;
    if (FAILED(factory->CreateFormatConverter(converter.GetAddressOf()))) return false;
    const WICPixelFormatGUID targetFmt = isJpeg ? GUID_WICPixelFormat24bppBGR : GUID_WICPixelFormat32bppBGRA;
    if (FAILED(converter->Initialize(frame.Get(), targetFmt, WICBitmapDitherTypeNone,
                                     nullptr, 0.0, WICBitmapPaletteTypeCustom))) return false;
    ComPtr<IWICStream> stream;
    if (FAILED(factory->CreateStream(stream.GetAddressOf())) ||
        FAILED(stream->InitializeFromFilename(dst, GENERIC_WRITE))) return false;
    ComPtr<IWICBitmapEncoder> encoder;
    if (FAILED(factory->CreateEncoder(GUID_ContainerFormatPng, nullptr, encoder.GetAddressOf())) ||
        FAILED(encoder->Initialize(stream.Get(), WICBitmapEncoderNoCache))) return false;
    ComPtr<IWICBitmapFrameEncode> outFrame;
    if (FAILED(encoder->CreateNewFrame(outFrame.GetAddressOf(), nullptr)) ||
        FAILED(outFrame->Initialize(nullptr)) ||
        FAILED(outFrame->SetSize(width, height))) return false;
    WICPixelFormatGUID outFmt = targetFmt;
    if (FAILED(outFrame->SetPixelFormat(&outFmt)) ||
        FAILED(outFrame->WriteSource(converter.Get(), nullptr)) ||
        FAILED(outFrame->Commit()) ||
        FAILED(encoder->Commit())) return false;
    printf("{\"ok\":true,\"width\":%u,\"height\":%u}\n", width, height);
    return true;
}

static bool decoderAvailable() {
    MFT_REGISTER_TYPE_INFO input{MFMediaType_Video, MFVideoFormat_H264};
    IMFActivate** decoders = nullptr;
    UINT32 count = 0;
    if (FAILED(MFTEnumEx(MFT_CATEGORY_VIDEO_DECODER,
                         MFT_ENUM_FLAG_SYNCMFT | MFT_ENUM_FLAG_ASYNCMFT | MFT_ENUM_FLAG_SORTANDFILTER,
                         &input, nullptr, &decoders, &count))) return false;
    for (UINT32 i = 0; i < count; ++i) decoders[i]->Release();
    CoTaskMemFree(decoders);
    return count != 0;
}

static bool localMp4(const wchar_t* path) {
    const size_t n = wcslen(path);
    // Exclude UNC, device names, alternate streams and remote mapped drives.
    if (n < 8 || !((path[0] >= 'A' && path[0] <= 'Z') || (path[0] >= 'a' && path[0] <= 'z')) ||
        path[1] != ':' || path[2] != L'\\' || wcschr(path + 2, L':') ||
        _wcsicmp(path + n - 4, L".mp4")) return false;
    const wchar_t drive[] = {path[0], L':', L'\\', 0};
    const UINT type = GetDriveTypeW(drive);
    if (type != DRIVE_FIXED && type != DRIVE_REMOVABLE && type != DRIVE_RAMDISK) return false;
    WIN32_FILE_ATTRIBUTE_DATA file{};
    if (!GetFileAttributesExW(path, GetFileExInfoStandard, &file) ||
        (file.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT)) ||
        file.nFileSizeHigh || !file.nFileSizeLow || file.nFileSizeLow > maxFile) return false;
    return true;
}

static bool probe(const wchar_t* path) {
    if (!localMp4(path)) return false;
    ComPtr<IMFByteStream> bytes;
    if (FAILED(MFCreateFile(MF_ACCESSMODE_READ, MF_OPENMODE_FAIL_IF_NOT_EXIST, MF_FILEFLAGS_NONE,
                            path, bytes.GetAddressOf()))) return false;
    QWORD length = 0;
    if (FAILED(bytes->GetLength(&length)) || !length || length > maxFile) return false;
    ComPtr<IMFAttributes> attributes;
    if (SUCCEEDED(bytes->QueryInterface(IID_PPV_ARGS(attributes.GetAddressOf())))) {
        attributes->SetString(MF_BYTESTREAM_CONTENT_TYPE, L"video/mp4");
    }
    ComPtr<IMFSourceReader> reader;
    if (FAILED(MFCreateSourceReaderFromByteStream(bytes.Get(), nullptr, reader.GetAddressOf()))) return false;

    PROPVARIANT value{};
    const HRESULT durationResult = reader->GetPresentationAttribute(
        MF_SOURCE_READER_MEDIASOURCE, MF_PD_DURATION, &value);
    const ULONGLONG ticks = SUCCEEDED(durationResult) && value.vt == VT_UI8 ? value.uhVal.QuadPart : 0;
    PropVariantClear(&value);
    if (!ticks || ticks > MAXLONGLONG) return false;

    ComPtr<IMFMediaType> audioType;
    const HRESULT audio = reader->GetNativeMediaType(MF_SOURCE_READER_FIRST_AUDIO_STREAM, 0,
                                                      audioType.GetAddressOf());
    if (FAILED(audio) && audio != MF_E_INVALIDSTREAMNUMBER && audio != MF_E_NO_MORE_TYPES) return false;

    const DWORD video = MF_SOURCE_READER_FIRST_VIDEO_STREAM;
    ComPtr<IMFMediaType> requested;
    if (FAILED(reader->SetStreamSelection(MF_SOURCE_READER_ALL_STREAMS, FALSE)) ||
        FAILED(reader->SetStreamSelection(video, TRUE)) ||
        FAILED(MFCreateMediaType(requested.GetAddressOf())) ||
        FAILED(requested->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Video)) ||
        FAILED(requested->SetGUID(MF_MT_SUBTYPE, MFVideoFormat_NV12)) ||
        FAILED(reader->SetCurrentMediaType(video, nullptr, requested.Get()))) return false;

    // An empty read can signal a stream tick or a format change. Require
    // real, uncompressed image data before accepting the metadata.
    for (unsigned i = 0; i < 32; ++i) {
        ComPtr<IMFSample> sample;
        DWORD flags = 0;
        if (FAILED(reader->ReadSample(video, 0, nullptr, &flags, nullptr, sample.GetAddressOf())) ||
            (flags & (MF_SOURCE_READERF_ERROR | MF_SOURCE_READERF_ENDOFSTREAM))) return false;
        if (!sample.Get()) continue;
        ComPtr<IMFMediaType> decoded;
        GUID format{};
        UINT32 width = 0, height = 0;
        DWORD byteCount = 0;
        if (FAILED(reader->GetCurrentMediaType(video, decoded.GetAddressOf())) ||
            FAILED(decoded->GetGUID(MF_MT_SUBTYPE, &format)) || format != MFVideoFormat_NV12 ||
            FAILED(MFGetAttributeSize(decoded.Get(), MF_MT_FRAME_SIZE, &width, &height)) ||
            !width || !height || FAILED(sample->GetTotalLength(&byteCount)) ||
            (ULONGLONG)width * height > (ULONGLONG)byteCount * 2 / 3) return false;
        printf("{\"width\":%u,\"height\":%u,\"durationSec\":%llu.%07u,\"audio\":%s}\n",
               width, height, ticks / 10000000, (unsigned)(ticks % 10000000),
               SUCCEEDED(audio) ? "true" : "false");
        return true;
    }
    return false;
}

int wmain(int argc, wchar_t** argv) {
    if (argc != 2 && argc != 4) return 2;
    SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX);
    if (FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) return 1;
    bool ok = false;
    if (argc == 4 && wcscmp(argv[1], L"--to-png") == 0) {
        ok = convertToPng(argv[2], argv[3]);
    } else if (argc == 2 && SUCCEEDED(MFStartup(MF_VERSION))) {
        if (wcscmp(argv[1], L"--self-test") == 0) {
            ok = decoderAvailable() && wicAvailable();
            if (ok) puts("{\"ok\":true,\"decoder\":\"Media Foundation\"}");
        } else {
            ok = probe(argv[1]);
        }
        MFShutdown();
    }
    CoUninitialize();
    if (!ok) puts("{\"ok\":false}");
    return ok ? 0 : 1;
}
