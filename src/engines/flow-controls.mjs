// Match whole accessible names only. The same patterns are embedded in JXA
// and used by the Windows tree adapter. A chat never accepts a user prompt.
export const controls = {
  siteError: /^(?:Something went wrong\. Please try again\.|出了点问题，请重试。|出错了，请重试。|发生错误，请重试。|發生錯誤，請再試一次。)$/i,
  retry: /^(?:Try again|重试|重試|再试一次|再試一次)$/i,
  chat: /^(?:Describe your goal, @ to add media, \/ for direct prompting|描述(?:你|您)?的?目标[，,]\s*(?:输入|使用)?\s*@\s*添加(?:媒体|素材)[，,]\s*(?:输入|使用)?\s*\/\s*(?:以)?直接(?:输入提示词|提示|生成|输入提示))$/,
  chatSettings: /^(?:Agent settings, (?:Standard|Deep thinking)|(?:智能体|Agent|代理)设置[，,：:]\s*(?:标准|深度思考|深度思维))$/,
  direct: /^(?:Describe the (image|video)|描述(?:你|您)?(?:想要生成的|想生成的|要生成的)?(图片|图像|视频))$/,
  remove: /^(?:Remove command|移除命令|移除指令|删除命令|删除指令)$/,
  clear: /^(?:Clear prompt|清空提示词|清除提示词|清除提示)$/,
  chats: /^(?:Chats|聊天|对话)$/,
  media: /^(?:All media|所有媒体|全部媒体|所有素材|全部素材)$/,
  commands: /^(?:Commands|命令|指令)$/,
  image: /^\/image (?:Generate an image directly|直接生成图片|直接生成图像|直接生成一张图片|直接生成一张图像)$/,
  video: /^\/video (?:Generate a video directly|直接生成视频|直接生成一段视频)$/,
};

// Names are selectable only if the exact enabled option occurs once in the
// current mode's family menu. These are never passed to the API provider.
export const flowModels = {
  image:["Nano Banana 3","Nano Banana 2","Nano Banana Pro","Nano Banana","Imagen 4"],
  video:["Omni 1.2 Flash","Omni 1.2","Veo 3.1","Veo 3.1 Fast","Veo 3.1 Quality","Veo 3.1 - Fast","Veo 3.1 - Quality","Veo 3.1 Lite"],
};
