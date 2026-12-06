export default function BoardSkeleton() {
    return (
        <div className="boardSkeleton" role="status" aria-label="프로젝트와 작업을 불러오는 중">
            {[0, 1, 2].map((column) => (
                <div className="skeletonColumn" key={column}>
                    <div className="skeletonLine skeletonHeading" />
                    {[0, 1, 2].map((card) => (
                        <div className="skeletonCard" key={card}>
                            <div className="skeletonLine skeletonTitle" />
                            <div className="skeletonLine" />
                            <div className="skeletonLine skeletonShort" />
                        </div>
                    ))}
                </div>
            ))}
            <span className="srOnly">프로젝트와 작업을 불러오는 중입니다.</span>
        </div>
    );
}
